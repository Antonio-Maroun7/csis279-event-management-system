import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useParams } from "react-router-dom";
import useUrlFilters from "../../../shared/hooks/useUrlFilters";
import Alert from "../../../shared/components/ui/Alert";
import Button from "../../../shared/components/ui/Button";
import EmptyState from "../../../shared/components/ui/EmptyState";
import PageHeader from "../../../shared/components/ui/PageHeader";
import Pagination from "../../../shared/components/ui/Pagination";
import Spinner from "../../../shared/components/ui/Spinner";
import StatCard from "../../../shared/components/ui/StatCard";
import { toastAdded } from "../../../shared/store/toastsSlice";
import { formatDateTime } from "../../../shared/utils/format";
import { fetchEvent, selectEventEntry } from "../../events/store/eventsSlice";
import forSession from "../../../shared/api/forSession";
import {
  buildAttendeesCsv,
  csvFileName,
  downloadTextFile,
} from "../attendeesCsv";
import { getEventAttendees } from "../services/registrationService";
import AttendeesTable from "../components/AttendeesTable";
import CheckInBox from "../components/CheckInBox";
import {
  checkInTicket,
  fetchAttendees,
  selectAttendees,
  selectAttendeesLoading,
} from "../store/attendeesSlice";

const PAGE_SIZE = 10;

// rows per request when exporting (the API's maximum page size)
const EXPORT_PAGE_SIZE = 50;

// the checkedIn filter of the API (true / false / missing) as a URL value
const CHECKED_IN_PARAM = { true: true, false: false };

/**
 * Attendees & check-in (/organizer/events/:id/attendees, events:create; the
 * API also checks the event belongs to the user): the event's numbers, the
 * "Check in by ticket code" box and the attendee table with a search and an
 * all / checked in / not yet filter (?search=&checkedIn=&page=), and
 * "Export CSV" (every page, with the current filters).
 * @returns {JSX.Element}
 */
const AttendeesView = () => {
  const { id } = useParams();
  const dispatch = useDispatch();
  const validId = /^\d+$/.test(id);
  const eventId = Number(id);
  const { params, page, searchText, setSearchText, setFilter, setPage } =
    useUrlFilters();
  const search = params.get("search") ?? "";
  const checkedInParam = params.get("checkedIn") ?? "";
  const checkedIn = CHECKED_IN_PARAM[checkedInParam];

  const eventEntry = useSelector((state) => selectEventEntry(state, eventId));
  const attendees = useSelector(selectAttendees);
  const loading = useSelector(selectAttendeesLoading);
  const event = eventEntry?.event;

  const [busyCode, setBusyCode] = useState(null);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (validId) {
      dispatch(fetchEvent(eventId));
    }
  }, [dispatch, validId, eventId]);

  // `attendees.stale` reloads the rows and the numbers after every check-in
  useEffect(() => {
    if (validId) {
      dispatch(
        fetchAttendees({
          eventId,
          filter: { search, checkedIn, page, limit: PAGE_SIZE },
        }),
      );
    }
  }, [dispatch, validId, eventId, search, checkedIn, page, attendees.stale]);

  /**
   * "Export CSV": loads EVERY page of the list with the current filters (50
   * rows per request) and downloads it as a UTF-8 CSV that Excel opens.
   * @returns {Promise<void>}
   */
  const handleExport = async () => {
    setError("");
    setExporting(true);
    try {
      const rows = [];
      let page = 1;
      let totalPages = 1;
      do {
        const result = await forSession(() =>
          getEventAttendees(eventId, {
            search,
            checkedIn,
            page,
            limit: EXPORT_PAGE_SIZE,
          }),
        );
        rows.push(...result.items);
        totalPages = result.totalPages;
        page += 1;
      } while (page <= totalPages);

      downloadTextFile(
        buildAttendeesCsv(rows),
        csvFileName(event?.title ?? `event-${eventId}`),
      );
      dispatch(
        toastAdded(
          `Exported ${rows.length} attendee${rows.length === 1 ? "" : "s"}.`,
          "success",
        ),
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setExporting(false);
    }
  };

  /**
   * Checks a ticket in and toasts "<Name> checked in". It throws the API's
   * message (CONFLICT, NOT_FOUND...) so the caller can show it.
   * @param {string} ticketCode the code, already trimmed and uppercased
   * @returns {Promise<void>}
   */
  const checkIn = async (ticketCode) => {
    const result = await dispatch(
      checkInTicket({ eventId, ticketCode }),
    ).unwrap();
    dispatch(toastAdded(result.message, "success"));
  };

  /**
   * "Check in" button of a row: the error goes to the page's alert.
   * @param {Object} attendee the row
   * @returns {Promise<void>}
   */
  const handleRowCheckIn = async (attendee) => {
    setError("");
    setBusyCode(attendee.ticket.code);
    try {
      await checkIn(attendee.ticket.code);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyCode(null);
    }
  };

  // the slice may still hold another event's data for one render
  const current = attendees.eventId === eventId;
  const forbidden =
    current &&
    attendees.status === "failed" &&
    ["FORBIDDEN", "NOT_FOUND"].includes(attendees.errorCode);
  const notYours = forbidden && attendees.errorCode === "FORBIDDEN";

  if (!validId || forbidden) {
    return (
      <div className="card">
        <EmptyState
          icon="✕"
          title={notYours ? "Not your event" : "Event not found"}
          text={
            notYours
              ? "You can only see the attendees of your own events."
              : "This event does not exist."
          }
          action={<Button to="/organizer/dashboard">Back to dashboard</Button>}
        />
      </div>
    );
  }

  const { stats } = attendees;
  const hasFilters = Boolean(search || checkedInParam);

  return (
    <>
      <Link to="/organizer/dashboard" className="back-link">
        ← Back to dashboard
      </Link>

      <PageHeader
        eyebrow="ATTENDEES & CHECK-IN"
        title={event ? event.title : "Attendees"}
        subtitle={event ? formatDateTime(event.startTime) : undefined}
        actions={
          event && (
            <>
              <Button variant="secondary" to={`/events/${event.id}`}>
                View event
              </Button>
              {event.status === "PUBLISHED" && (
                <Button to={`/organizer/events/${event.id}/check-in`}>
                  Door check-in
                </Button>
              )}
            </>
          )
        }
      />

      <div className="grid grid-3">
        <StatCard
          label="Registered"
          value={`${stats.registered} / ${stats.capacity}`}
          icon="◎"
          hint="Confirmed seats"
        />
        <StatCard
          label="Checked in"
          value={stats.checkedIn}
          icon="✓"
          hint={`${stats.registered - stats.checkedIn} still to arrive`}
        />
        <StatCard
          label="Check-in rate"
          value={`${stats.checkInRate}%`}
          icon="%"
          hint="Checked in / registered"
        />
      </div>

      <div className="mt-4">
        <CheckInBox onCheckIn={checkIn} busy={attendees.checkingIn} />
      </div>

      <section className="mt-4">
        <div className="section-head">
          <div>
            <h2 className="section-title">Attendees</h2>
            <p className="subtitle">Search by name, email or ticket code.</p>
          </div>
          <div className="toolbar">
            <div className="search">
              <input
                className="input"
                type="search"
                placeholder="Search attendees"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                aria-label="Search attendees"
              />
            </div>
            <select
              className="select select-auto"
              value={checkedInParam}
              onChange={(e) => setFilter("checkedIn", e.target.value)}
              aria-label="Filter by check-in"
            >
              <option value="">All attendees</option>
              <option value="true">Checked in</option>
              <option value="false">Not yet</option>
            </select>
            <Button
              variant="secondary"
              onClick={handleExport}
              loading={exporting}
              disabled={exporting || attendees.total === 0}
            >
              Export CSV
            </Button>
          </div>
        </div>

        <Alert variant="danger" onClose={() => setError("")} className="mb-3">
          {error || attendees.error}
        </Alert>

        {loading || !current ? (
          <div className="card">
            <Spinner label="Loading attendees..." />
          </div>
        ) : attendees.items.length === 0 ? (
          <div className="card">
            <EmptyState
              icon="◎"
              title={hasFilters ? "No attendees found" : "No attendees yet"}
              text={
                hasFilters
                  ? "Try another search or filter."
                  : "Registrations will appear here as attendees sign up."
              }
            />
          </div>
        ) : (
          <>
            <AttendeesTable
              attendees={attendees.items}
              busy={attendees.checkingIn}
              busyCode={busyCode}
              onCheckIn={handleRowCheckIn}
            />
            <Pagination
              page={attendees.page}
              totalPages={attendees.totalPages}
              total={attendees.total}
              onPageChange={setPage}
            />
          </>
        )}
      </section>
    </>
  );
};

export default AttendeesView;

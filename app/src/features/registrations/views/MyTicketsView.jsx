import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import useUrlFilters from "../../../shared/hooks/useUrlFilters";
import Alert from "../../../shared/components/ui/Alert";
import Badge from "../../../shared/components/ui/Badge";
import Button from "../../../shared/components/ui/Button";
import ConfirmModal from "../../../shared/components/ui/ConfirmModal";
import EmptyState from "../../../shared/components/ui/EmptyState";
import PageHeader from "../../../shared/components/ui/PageHeader";
import Pagination from "../../../shared/components/ui/Pagination";
import Spinner from "../../../shared/components/ui/Spinner";
import { toastAdded } from "../../../shared/store/toastsSlice";
import TicketCard from "../components/TicketCard";
import {
  cancelRegistration,
  fetchMyRegistrations,
  selectTickets,
  selectTicketsLoading,
} from "../store/registrationsSlice";

const PAGE_SIZE = 5;

// the API's RegistrationTab enum, with the key of its number in `counts`
const TABS = [
  { value: "UPCOMING", label: "Upcoming", count: "upcoming" },
  { value: "PAST", label: "Past", count: "past" },
  { value: "CANCELLED", label: "Cancelled", count: "cancelled" },
];

// what the empty state says for each tab
const EMPTY_TEXT = {
  UPCOMING: "You have no upcoming tickets. Find an event and register!",
  PAST: "Tickets of events that already took place appear here.",
  CANCELLED: "Registrations you cancelled appear here.",
};

/**
 * My tickets (/my-tickets): the attendee's registrations in three tabs
 * (UPCOMING / PAST / CANCELLED, each with its count), as ticket cards with
 * pagination and "Cancel registration" for the upcoming ones. The tab and the
 * page live in the URL (?tab=PAST&page=2).
 * @returns {JSX.Element}
 */
const MyTicketsView = () => {
  const dispatch = useDispatch();
  const { params, page, setFilter, setPage } = useUrlFilters();
  const requestedTab = params.get("tab");
  const tab = TABS.some((item) => item.value === requestedTab)
    ? requestedTab
    : "UPCOMING";

  const tickets = useSelector(selectTickets);
  const loading = useSelector(selectTicketsLoading);

  const [ticketToCancel, setTicketToCancel] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState("");

  // `tickets.stale` reloads the list after a cancel / an event change
  useEffect(() => {
    dispatch(fetchMyRegistrations({ tab, page, limit: PAGE_SIZE }));
  }, [dispatch, tab, page, tickets.stale]);

  // cancelling the last ticket of a page (or an old link): go back one page
  useEffect(() => {
    if (
      tickets.status === "succeeded" &&
      tickets.items.length === 0 &&
      page > 1
    ) {
      setPage(Math.min(page - 1, tickets.totalPages));
    }
  }, [tickets.status, tickets.items.length, tickets.totalPages, page, setPage]);

  /**
   * Cancels the registration chosen in the dialog.
   * @returns {Promise<void>}
   */
  const handleConfirmCancel = async () => {
    setError("");
    setCancelling(true);
    try {
      await dispatch(
        cancelRegistration({
          id: ticketToCancel.id,
          eventId: ticketToCancel.eventId,
        }),
      ).unwrap();
      dispatch(
        toastAdded(
          `Your registration for "${ticketToCancel.event.title}" was cancelled.`,
          "info",
        ),
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setCancelling(false);
      setTicketToCancel(null);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="MY TICKETS"
        title="My tickets"
        subtitle="Your registrations and the ticket codes to show at the door."
        actions={
          <Button variant="secondary" to="/events">
            Browse events
          </Button>
        }
      />

      <div className="tabs" role="tablist">
        {TABS.map((item) => (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={tab === item.value}
            className={`tab ${tab === item.value ? "active" : ""}`}
            onClick={() => setFilter("tab", item.value)}
          >
            {item.label}
            <Badge color={tab === item.value ? "purple" : "slate"}>
              {tickets.counts[item.count]}
            </Badge>
          </button>
        ))}
      </div>

      <Alert variant="danger" onClose={() => setError("")} className="mb-3">
        {error || tickets.error}
      </Alert>

      {loading ? (
        <div className="card">
          <Spinner label="Loading your tickets..." />
        </div>
      ) : tickets.items.length === 0 ? (
        <div className="card">
          <EmptyState
            icon="▤"
            title="No tickets here"
            text={EMPTY_TEXT[tab]}
            action={
              tab === "UPCOMING" && <Button to="/events">Browse events</Button>
            }
          />
        </div>
      ) : (
        <>
          <div className="ticket-list">
            {tickets.items.map((registration) => (
              <TicketCard
                key={registration.id}
                registration={registration}
                busy={cancelling}
                onCancel={setTicketToCancel}
              />
            ))}
          </div>
          <Pagination
            page={tickets.page}
            totalPages={tickets.totalPages}
            total={tickets.total}
            onPageChange={setPage}
          />
        </>
      )}

      <ConfirmModal
        show={Boolean(ticketToCancel)}
        title="Cancel your registration?"
        message={
          ticketToCancel &&
          `Your seat at "${ticketToCancel.event.title}" will be given back and the ticket ${ticketToCancel.ticket.code} will stop working.`
        }
        confirmLabel="Cancel registration"
        cancelLabel="Keep my seat"
        loading={cancelling}
        onConfirm={handleConfirmCancel}
        onCancel={() => setTicketToCancel(null)}
      />
    </>
  );
};

export default MyTicketsView;

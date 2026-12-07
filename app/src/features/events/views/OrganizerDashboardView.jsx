import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import useAuth from "../../auth/context/useAuth";
import useUrlFilters from "../../../shared/hooks/useUrlFilters";
import Alert from "../../../shared/components/ui/Alert";
import Button from "../../../shared/components/ui/Button";
import ConfirmModal from "../../../shared/components/ui/ConfirmModal";
import EmptyState from "../../../shared/components/ui/EmptyState";
import PageHeader from "../../../shared/components/ui/PageHeader";
import Pagination from "../../../shared/components/ui/Pagination";
import Spinner from "../../../shared/components/ui/Spinner";
import StatCard from "../../../shared/components/ui/StatCard";
import { toastAdded } from "../../../shared/store/toastsSlice";
import CancelEventModal from "../components/CancelEventModal";
import ManagedEventFilters from "../components/ManagedEventFilters";
import ManagedEventsTable from "../components/ManagedEventsTable";
import { formatNextEvent } from "../eventFormat";
import {
  cancelEvent,
  deleteEvent,
  publishEvent,
} from "../store/eventThunks";
import {
  fetchManagedEvents,
  selectManagedEvents,
  selectManagedEventsLoading,
} from "../store/managedEventsSlice";

const PAGE_SIZE = 10;

/**
 * "Good morning" / "Good afternoon" / "Good evening"
 * @returns {string}
 */
const getGreeting = () => {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
};

/**
 * Organizer dashboard (/organizer/dashboard, events:create): the counts of
 * the organizer's events, then a filterable, paginated table with the row
 * actions (edit, publish, cancel, delete a draft, attendees). The filters
 * live in the URL (?search=&status=&page=).
 * @returns {JSX.Element}
 */
const OrganizerDashboardView = () => {
  const dispatch = useDispatch();
  const { user } = useAuth();
  const { params, page, searchText, setSearchText, setFilter, setPage } =
    useUrlFilters();
  const search = params.get("search") ?? "";
  const status = params.get("status") ?? "";

  const list = useSelector(selectManagedEvents);
  const loading = useSelector(selectManagedEventsLoading);
  const { counts } = list;

  const [error, setError] = useState("");
  const [busyEventId, setBusyEventId] = useState(null);
  const [eventToCancel, setEventToCancel] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [eventToDelete, setEventToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // `list.stale` reloads the table and the counts after any event change
  useEffect(() => {
    dispatch(fetchManagedEvents({ search, status, page, limit: PAGE_SIZE }));
  }, [dispatch, search, status, page, list.stale]);

  // deleting the last row of a page (or an old link): go back one page
  useEffect(() => {
    if (list.status === "succeeded" && list.items.length === 0 && page > 1) {
      setPage(Math.min(page - 1, list.totalPages));
    }
  }, [list.status, list.items.length, list.totalPages, page, setPage]);

  /**
   * Runs an event action, then toasts its result or shows the API's message.
   * @param {Promise} request the dispatched thunk
   * @param {string} message the success toast
   * @returns {Promise<void>}
   */
  const runAction = async (request, message) => {
    setError("");
    try {
      await request.unwrap();
      dispatch(toastAdded(message, "success"));
    } catch (err) {
      setError(err.message);
    }
  };

  /**
   * Publishes a draft from its row.
   * @param {Object} event the draft
   * @returns {Promise<void>}
   */
  const handlePublish = async (event) => {
    setBusyEventId(event.id);
    await runAction(
      dispatch(publishEvent(event.id)),
      `"${event.title}" is now published and visible to attendees.`,
    );
    setBusyEventId(null);
  };

  /**
   * Cancels the event chosen in the dialog.
   * @returns {Promise<void>}
   */
  const handleConfirmCancel = async () => {
    setCancelling(true);
    await runAction(
      dispatch(cancelEvent(eventToCancel.id)),
      `"${eventToCancel.title}" was cancelled.`,
    );
    setCancelling(false);
    setEventToCancel(null);
  };

  /**
   * Deletes the draft chosen in the dialog.
   * @returns {Promise<void>}
   */
  const handleConfirmDelete = async () => {
    setDeleting(true);
    await runAction(
      dispatch(deleteEvent(eventToDelete.id)),
      `Draft "${eventToDelete.title}" was deleted.`,
    );
    setDeleting(false);
    setEventToDelete(null);
  };

  const hasFilters = Boolean(search || status);

  return (
    <>
      <PageHeader
        eyebrow="OVERVIEW"
        title={`${getGreeting()}, ${user.firstName}.`}
        subtitle="Here is what is happening across your events."
        actions={<Button to="/organizer/events/new">＋ Create event</Button>}
      />

      <div className="grid grid-4">
        <StatCard
          label="Total events"
          value={counts.total}
          icon="▦"
          hint={`${counts.published} published · ${counts.draft} drafts`}
        />
        <StatCard
          label="Upcoming"
          value={counts.upcoming}
          icon="◷"
          hint={formatNextEvent(counts.nextStartTime)}
        />
        <StatCard
          label="Completed"
          value={counts.completed}
          icon="✓"
          hint="Already ended"
        />
        <StatCard
          label="Cancelled"
          value={counts.cancelled}
          icon="✕"
          hint="Kept for history"
        />
      </div>

      <section className="mt-4">
        <div className="section-head">
          <div>
            <h2 className="section-title">My events</h2>
            <p className="subtitle">Capacity, status and quick actions.</p>
          </div>
          <ManagedEventFilters
            search={searchText}
            status={status}
            onSearchChange={setSearchText}
            onStatusChange={(value) => setFilter("status", value)}
          />
        </div>

        <Alert variant="danger" onClose={() => setError("")} className="mb-3">
          {error || list.error}
        </Alert>

        {loading ? (
          <div className="card">
            <Spinner label="Loading your events..." />
          </div>
        ) : list.items.length === 0 ? (
          <div className="card">
            <EmptyState
              icon="▦"
              title={hasFilters ? "No events found" : "No events yet"}
              text={
                hasFilters
                  ? "Try another title or status."
                  : "Create your first event: save it as a draft or publish it right away."
              }
              action={
                !hasFilters && (
                  <Button to="/organizer/events/new">＋ Create event</Button>
                )
              }
            />
          </div>
        ) : (
          <>
            <ManagedEventsTable
              events={list.items}
              busyEventId={busyEventId}
              onPublish={handlePublish}
              onCancel={setEventToCancel}
              onDelete={setEventToDelete}
            />
            <Pagination
              page={list.page}
              totalPages={list.totalPages}
              total={list.total}
              onPageChange={setPage}
            />
          </>
        )}
      </section>

      <CancelEventModal
        event={eventToCancel}
        loading={cancelling}
        onConfirm={handleConfirmCancel}
        onClose={() => setEventToCancel(null)}
      />

      <ConfirmModal
        show={Boolean(eventToDelete)}
        title="Delete this draft?"
        message={
          eventToDelete &&
          `"${eventToDelete.title}" will be removed permanently. Published events are cancelled instead of deleted.`
        }
        confirmLabel="Delete draft"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setEventToDelete(null)}
      />
    </>
  );
};

export default OrganizerDashboardView;

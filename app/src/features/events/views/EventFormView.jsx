import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useNavigate, useParams } from "react-router-dom";
import useAuth from "../../auth/context/useAuth";
import Alert from "../../../shared/components/ui/Alert";
import Button from "../../../shared/components/ui/Button";
import EmptyState from "../../../shared/components/ui/EmptyState";
import PageHeader from "../../../shared/components/ui/PageHeader";
import Spinner from "../../../shared/components/ui/Spinner";
import { toastAdded } from "../../../shared/store/toastsSlice";
import {
  fetchCategories,
  selectActiveCategories,
  selectCategoriesError,
  selectCategoriesLoading,
} from "../../categories/store/categoriesSlice";
import { fetchVenues, selectVenues } from "../../venues/store/venuesSlice";
import CancelEventModal from "../components/CancelEventModal";
import EventForm from "../components/EventForm";
import { EventStatus, isEditable } from "../eventFormat";
import { cancelEvent, createEvent, updateEvent } from "../store/eventThunks";
import { fetchEvent, selectEventEntry } from "../store/eventsSlice";

const DASHBOARD = "/organizer/dashboard";

/**
 * true once the venues of the form (ALL venues, no admin filter) are loaded:
 * the venues slice is shared with the admin page, which filters it.
 * @param {Object} state the Redux state
 * @returns {boolean}
 */
const selectAllVenuesLoaded = (state) =>
  state.venues.status === "succeeded" && state.venues.filterKey === "{}";

/**
 * /organizer/events/new      -> create
 * /organizer/events/:id/edit -> edit
 *
 * Categories and venues come from their shared slices, the event (when
 * editing) from the events cache. The API's messages (double booking, start
 * in the past, capacity below the confirmed registrations, hidden category...)
 * are shown inside the form.
 * @returns {JSX.Element}
 */
const EventFormView = () => {
  const { id } = useParams();
  const isNew = !id;
  const validId = isNew || /^\d+$/.test(id);
  const eventId = Number(id);
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { user, can } = useAuth();

  const [showCancel, setShowCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [pageError, setPageError] = useState("");

  const categories = useSelector(selectActiveCategories);
  const categoriesLoading = useSelector(selectCategoriesLoading);
  const categoriesError = useSelector(selectCategoriesError);
  const venues = useSelector(selectVenues);
  const venuesLoaded = useSelector(selectAllVenuesLoaded);
  const entry = useSelector((state) => selectEventEntry(state, eventId));

  // the form needs the categories, the venues and (when editing) the event
  useEffect(() => {
    dispatch(fetchCategories());
    dispatch(fetchVenues());
  }, [dispatch]);

  useEffect(() => {
    if (!isNew && validId) {
      dispatch(fetchEvent(eventId));
    }
  }, [dispatch, isNew, validId, eventId]);

  const event = isNew ? null : entry?.event;

  /**
   * Saves the form. It throws the API's message, which useForm shows in the form.
   * @param {Object} input the EventInput built by the form
   * @param {"draft"|"publish"|"save"} action the button that was used
   * @returns {Promise<void>}
   */
  const handleSave = async (input, action) => {
    const publish = action === "publish";

    if (isNew) {
      const created = await dispatch(createEvent({ input, publish })).unwrap();
      dispatch(
        toastAdded(
          publish
            ? `"${created.title}" was created and published.`
            : `"${created.title}" was saved as a draft.`,
        ),
      );
    } else {
      const updated = await dispatch(
        updateEvent({ id: eventId, input, publish }),
      ).unwrap();
      dispatch(
        toastAdded(
          publish
            ? `"${updated.title}" was saved and published.`
            : `"${updated.title}" was updated.`,
        ),
      );
    }
    navigate(DASHBOARD);
  };

  /**
   * Cancels the event after the confirmation.
   * @returns {Promise<void>}
   */
  const handleConfirmCancel = async () => {
    try {
      setCancelling(true);
      await dispatch(cancelEvent(eventId)).unwrap();
      dispatch(toastAdded(`"${event.title}" was cancelled.`));
      navigate(DASHBOARD);
    } catch (err) {
      setPageError(err.message);
      setShowCancel(false);
      setCancelling(false);
    }
  };

  const loadFailed =
    !validId ||
    categoriesError ||
    (!isNew && entry?.status === "failed" && !event);

  if (loadFailed) {
    const notFound =
      !validId || ["NOT_FOUND", "FORBIDDEN"].includes(entry?.errorCode);
    return (
      <div className="card">
        <EmptyState
          icon="▦"
          title={
            notFound ? "Event not found" : "This event cannot be opened"
          }
          text={
            notFound
              ? "It does not exist, or you cannot see it."
              : entry?.error || categoriesError
          }
          action={<Button to={DASHBOARD}>Back to dashboard</Button>}
        />
      </div>
    );
  }

  if (categoriesLoading || !venuesLoaded || (!isNew && !event)) {
    return (
      <div className="card">
        <Spinner label="Loading the event form..." />
      </div>
    );
  }

  // published events are public, so another organizer could open this URL:
  // the API would refuse the save (FORBIDDEN), we say it before they type anything
  const isMine =
    !event || can("events:manage_any") || event.organizerId === user.id;

  return (
    <>
      <Link to={DASHBOARD} className="back-link">
        ← Back to dashboard
      </Link>

      <PageHeader
        eyebrow="EVENT BUILDER"
        title={isNew ? "Create a new event" : `Edit "${event.title}"`}
        subtitle={
          isNew
            ? "Complete the details, save a draft, or publish when ready."
            : "Changes are visible to attendees as soon as you save."
        }
      />

      <Alert variant="danger" onClose={() => setPageError("")} className="mb-3">
        {pageError}
      </Alert>

      {!isMine ? (
        <div className="card">
          <EmptyState
            icon="✕"
            title="You can only manage your own events"
            text="This event belongs to another organizer."
            action={<Button to={`/events/${event.id}`}>View event</Button>}
          />
        </div>
      ) : event && !isEditable(event) ? (
        <div className="card">
          <EmptyState
            icon="✕"
            title="This event can no longer be edited"
            text={
              event.status === EventStatus.CANCELLED
                ? "It was cancelled. Its registrations stay in the history."
                : "It has already ended."
            }
            action={<Button to={`/events/${event.id}`}>View event</Button>}
          />
        </div>
      ) : (
        <EventForm
          event={event}
          categories={categories}
          venues={venues}
          onSave={handleSave}
          onCancelEvent={() => setShowCancel(true)}
        />
      )}

      <CancelEventModal
        event={showCancel ? event : null}
        loading={cancelling}
        onConfirm={handleConfirmCancel}
        onClose={() => setShowCancel(false)}
      />
    </>
  );
};

export default EventFormView;

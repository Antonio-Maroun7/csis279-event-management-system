import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useParams } from "react-router-dom";
import useAuth from "../../auth/context/useAuth";
import Button from "../../../shared/components/ui/Button";
import EmptyState from "../../../shared/components/ui/EmptyState";
import Spinner from "../../../shared/components/ui/Spinner";
import RegistrationBox from "../../registrations/components/RegistrationBox";
import EventInfo from "../components/EventInfo";
import SeatsCard from "../components/SeatsCard";
import useEventSeats from "../hooks/useEventSeats";
import { fetchEvent, selectEventEntry } from "../store/eventsSlice";

/**
 * Event Details (/events/:id): the event from the cache (reloaded when it is
 * stale), the registration box for attendees and the Edit / Attendees
 * shortcuts for the event's manager.
 * @returns {JSX.Element}
 */
const EventDetailsView = () => {
  const { id } = useParams();
  const dispatch = useDispatch();
  const { user, can } = useAuth();

  // "/events/abc" can't be an event: don't even ask the API
  const validId = /^\d+$/.test(id);
  const eventId = Number(id);
  const entry = useSelector((state) => selectEventEntry(state, eventId));
  // live seats: the seats card and "Register" (sold out) update by themselves
  useEventSeats(validId ? [eventId] : []);

  // `entry.stale` reloads the event after a registration or an organizer's
  // change, so the seats are always up to date
  useEffect(() => {
    if (validId) {
      dispatch(fetchEvent(eventId));
    }
  }, [dispatch, validId, eventId, entry?.stale]);

  const event = entry?.event;

  if (validId && !event && entry?.status !== "failed") {
    return (
      <div className="card">
        <Spinner label="Loading event..." />
      </div>
    );
  }

  // NOT_FOUND (or a draft of someone else), an invalid id, or a network error
  if (!validId || !event) {
    const notFound =
      !validId || ["NOT_FOUND", "FORBIDDEN"].includes(entry.errorCode);
    return (
      <div className="card">
        <EmptyState
          icon="▦"
          title={notFound ? "Event not found" : "Cannot load this event"}
          text={
            notFound
              ? "This event does not exist, or it is not published yet."
              : entry.error
          }
          action={
            <>
              {!notFound && (
                <Button
                  variant="secondary"
                  onClick={() => dispatch(fetchEvent(eventId))}
                >
                  Try again
                </Button>
              )}
              <Button to="/events">Back to events</Button>
            </>
          }
        />
      </div>
    );
  }

  const canManage =
    can("events:create") &&
    (event.organizerId === user?.id || can("events:manage_any"));

  return (
    <>
      <Link to="/events" className="back-link">
        ← All events
      </Link>

      <div className="detail-layout">
        <EventInfo event={event} />
        <SeatsCard event={event} canManage={canManage}>
          <RegistrationBox event={event} />
        </SeatsCard>
      </div>
    </>
  );
};

export default EventDetailsView;

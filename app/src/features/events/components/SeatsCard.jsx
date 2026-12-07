import { useState } from "react";
import Button from "../../../shared/components/ui/Button";
import { EventStatus, formatPrice, getSeatsPercent } from "../eventFormat";

/**
 * Side card of Event Details: seats taken / capacity, progress bar, price,
 * the registration box (children) and the manager's shortcuts.
 * @param {Object} props
 * @param {Object} props.event an event as sent by the API (camelCase)
 * @param {boolean} [props.canManage] true for the event's organizer (or an admin):
 *   shows the Edit, Attendees and Door check-in buttons
 * @param {React.ReactNode} [props.children] the registration box
 * @returns {JSX.Element}
 */
const SeatsCard = ({ event, canManage = false, children }) => {
  const [copied, setCopied] = useState(false); // state to track if the share link has been copied
  const soldOut = event.seatsLeft === 0;

  /** Copies the page address; ignored when the browser blocks the clipboard. */
  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard blocked by the browser: nothing to do
    }
  };

  return (
    <aside className="card card-pad sticky-card">
      <div className="small">Registration</div>

      <div className="seat-count">
        <div>
          <div className="seat-count-value">
            {event.seatsTaken} <span>/ {event.capacity}</span>
          </div>
          <div className="small">confirmed attendees</div>
        </div>
        {event.status === EventStatus.PUBLISHED && !event.isPast && (
          <span className="live">
            {soldOut ? "Sold out" : `${event.seatsLeft} seats left`}
          </span>
        )}
      </div>

      <div className="progress" aria-label="Seats taken">
        <span style={{ width: `${getSeatsPercent(event)}%` }} />
      </div>

      {event.status === EventStatus.CANCELLED && (
        <div className="notice notice-danger mt-3">
          This event was cancelled by the organizer.
        </div>
      )}
      {event.status === EventStatus.DRAFT && (
        <div className="notice notice-info mt-3">
          This is a draft: only you can see it until it is published.
        </div>
      )}
      {event.status === EventStatus.PUBLISHED && event.isPast && (
        <div className="notice notice-info mt-3">This event has ended.</div>
      )}

      <div className="mt-4">
        <div className="small">Price</div>
        <div className="big-price">{formatPrice(event.price)}</div>
      </div>

      {children}

      {canManage && (
        <>
          {event.status !== EventStatus.DRAFT && (
            <Button
              variant="secondary"
              full
              className="mt-2"
              to={`/organizer/events/${event.id}/attendees`}
            >
              Attendees &amp; check-in
            </Button>
          )}
          {event.status === EventStatus.PUBLISHED && (
            <Button
              variant="secondary"
              full
              className="mt-2"
              to={`/organizer/events/${event.id}/check-in`}
            >
              Door check-in (face / QR)
            </Button>
          )}
          {!event.isPast &&
            [EventStatus.DRAFT, EventStatus.PUBLISHED].includes(
              event.status,
            ) && (
              <Button
                variant="ghost"
                full
                className="mt-2"
                to={`/organizer/events/${event.id}/edit`}
              >
                Edit event
              </Button>
            )}
        </>
      )}

      <Button variant="ghost" full className="mt-2" onClick={handleShare}>
        {copied ? "Link copied ✓" : "Share event"}
      </Button>
    </aside>
  );
};

export default SeatsCard;

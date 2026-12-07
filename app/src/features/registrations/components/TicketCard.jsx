import { Link } from "react-router-dom";
import Badge from "../../../shared/components/ui/Badge";
import Button from "../../../shared/components/ui/Button";
import { formatDateTime, formatTime } from "../../../shared/utils/format";
import { getCategoryColor } from "../../categories/categoryColors";
import { formatPrice, isOpenForRegistration } from "../../events/eventFormat";
import TicketQr from "./TicketQr";

/**
 * One ticket of "My tickets": event, date, venue, the big ticket code, its QR
 * code with "Download ticket" (valid tickets only), the checked-in / cancelled
 * badge, and "Cancel registration" while it is allowed.
 * @param {Object} props
 * @param {Object} props.registration a registration with its `event` and `ticket` (camelCase)
 * @param {boolean} props.busy true while a cancel request runs (button disabled)
 * @param {(registration: Object) => void} props.onCancel opens the cancel dialog
 * @returns {JSX.Element}
 */
const TicketCard = ({ registration, busy, onCancel }) => {
  const { event, ticket } = registration;
  const cancelled = registration.status === "CANCELLED";
  const canCancel =
    !cancelled && !ticket.checkedInAt && isOpenForRegistration(event);

  return (
    <article className="card ticket-card">
      <div
        className={`ticket-side cover-${getCategoryColor(event.categoryId)}`}
      />

      <div className="ticket-body">
        <div className="badge-row">
          {cancelled && <Badge color="red">Registration cancelled</Badge>}
          {!cancelled && ticket.checkedInAt && (
            <Badge color="green">
              Checked in · {formatTime(ticket.checkedInAt)}
            </Badge>
          )}
          {event.status === "CANCELLED" && !cancelled && (
            <Badge color="red">Event cancelled</Badge>
          )}
        </div>

        <Link to={`/events/${event.id}`} className="event-title title-link">
          {event.title}
        </Link>
        <div className="meta">
          <span>◷ {formatDateTime(event.startTime)}</span>
          <span>
            ⌖ {event.venue.name}, {event.venue.city}
          </span>
          <span>{formatPrice(event.price)}</span>
        </div>
      </div>

      <div className="ticket-stub">
        <div className="small">Ticket code</div>
        <div className={`ticket-code ${cancelled ? "is-void" : ""}`}>
          {ticket.code}
        </div>
        {!cancelled && event.status !== "CANCELLED" && (
          <TicketQr code={ticket.code} event={event} size={140} />
        )}
        {canCancel && (
          <Button
            variant="danger"
            size="sm"
            disabled={busy}
            onClick={() => onCancel(registration)}
          >
            Cancel registration
          </Button>
        )}
      </div>
    </article>
  );
};

export default TicketCard;

import Button from "../../../shared/components/ui/Button";
import { formatTime } from "../../../shared/utils/format";
import CategoryBadge from "../../categories/components/CategoryBadge";
import { getCategoryColor } from "../../categories/categoryColors";
import { formatPrice, getDateParts } from "../eventFormat";

/**
 * One event in the Events Home grid.
 * The cover color follows the category color, like the badge.
 * @param {Object} props
 * @param {Object} props.event an event as sent by the API (camelCase)
 * @returns {JSX.Element}
 */
const EventCard = ({ event }) => {
  const { day, month } = getDateParts(event.startTime);
  const color = getCategoryColor(event.category.id);

  return (
    <article className="card event-card">
      <div className={`event-cover cover-${color}`}>
        <div className="date-box">
          <b>{day}</b>
          <span>{month}</span>
        </div>
      </div>

      <div className="event-body">
        <div>
          <CategoryBadge category={event.category} />
        </div>
        <div className="event-title">{event.title}</div>
        <div className="meta">
          <span>◷ {formatTime(event.startTime)}</span>
          <span>
            ⌖ {event.venue.name}, {event.venue.city}
          </span>
        </div>
        <div className="small mt-1">
          {event.seatsLeft === 0 ? "Sold out" : `${event.seatsLeft} seats left`}
        </div>

        <div className="event-footer">
          <span className="price">{formatPrice(event.price)}</span>
          <Button variant="secondary" size="sm" to={`/events/${event.id}`}>
            View details
          </Button>
        </div>
      </div>
    </article>
  );
};

export default EventCard;

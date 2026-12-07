import Badge from "../../../shared/components/ui/Badge";
import { EVENT_STATUS, EventStatus } from "../eventFormat";

/**
 * Colored status label: Draft, Published, Cancelled, Completed.
 * A published event that already ended is shown as "Ended".
 * @param {Object} props
 * @param {{ status: string, isPast: boolean }} props.event
 * @returns {JSX.Element}
 */
const EventStatusBadge = ({ event }) => {
  if (event.status === EventStatus.PUBLISHED && event.isPast) {
    return <Badge color="blue">Ended</Badge>;
  }

  const { label, color } =
    EVENT_STATUS[event.status] || EVENT_STATUS[EventStatus.DRAFT];
  return <Badge color={color}>{label}</Badge>;
};

export default EventStatusBadge;

import { Link } from "react-router-dom";
import Button from "../../../shared/components/ui/Button";
import { formatDate, formatTime } from "../../../shared/utils/format";
import { EventStatus, getSeatsPercent, isEditable } from "../eventFormat";
import EventStatusBadge from "./EventStatusBadge";

/**
 * Organizer dashboard table: date, seats, status and the actions allowed
 * for each status:
 * - draft: Edit, Publish, Delete
 * - published (not ended): Edit, Attendees, Door check-in, Cancel
 * - cancelled / ended: View, Attendees
 * @param {Object} props
 * @param {Object[]} props.events the page of events (camelCase, as sent by the API)
 * @param {number|null} props.busyEventId the event whose action is running (its buttons are disabled)
 * @param {(event: Object) => void} props.onPublish
 * @param {(event: Object) => void} props.onCancel opens the cancel dialog
 * @param {(event: Object) => void} props.onDelete opens the delete dialog
 * @returns {JSX.Element}
 */
const ManagedEventsTable = ({
  events,
  busyEventId,
  onPublish,
  onCancel,
  onDelete,
}) => {
  return (
    <div className="card table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th>Event</th>
            <th>Date</th>
            <th>Registered</th>
            <th>Status</th>
            <th className="text-end">Actions</th>
          </tr>
        </thead>
        <tbody>
          {events.map((event) => {
            const busy = busyEventId === event.id;
            const editable = isEditable(event);

            return (
              <tr key={event.id}>
                <td>
                  <Link
                    to={`/events/${event.id}`}
                    className="name-cell title-link"
                  >
                    {event.title}
                  </Link>
                  <div className="small">
                    {event.venue.name}, {event.venue.city}
                  </div>
                </td>
                <td>
                  {formatDate(event.startTime)}
                  <div className="small">{formatTime(event.startTime)}</div>
                </td>
                <td>
                  <b>
                    {event.seatsTaken} / {event.capacity}
                  </b>
                  <div className="progress table-progress">
                    <span style={{ width: `${getSeatsPercent(event)}%` }} />
                  </div>
                </td>
                <td>
                  <EventStatusBadge event={event} />
                </td>
                <td className="text-end">
                  <div className="table-actions">
                    {editable ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        to={`/organizer/events/${event.id}/edit`}
                      >
                        Edit
                      </Button>
                    ) : (
                      <Button
                        variant="ghost"
                        size="sm"
                        to={`/events/${event.id}`}
                      >
                        View
                      </Button>
                    )}
                    {event.status !== EventStatus.DRAFT && (
                      <Button
                        variant="ghost"
                        size="sm"
                        to={`/organizer/events/${event.id}/attendees`}
                      >
                        Attendees
                      </Button>
                    )}
                    {event.status === EventStatus.PUBLISHED && (
                      <Button
                        variant="ghost"
                        size="sm"
                        to={`/organizer/events/${event.id}/check-in`}
                      >
                        Door check-in
                      </Button>
                    )}
                    {event.status === EventStatus.DRAFT && editable && (
                      <Button
                        variant="success"
                        size="sm"
                        loading={busy}
                        disabled={busyEventId !== null}
                        onClick={() => onPublish(event)}
                      >
                        Publish
                      </Button>
                    )}
                    {event.status === EventStatus.DRAFT && (
                      <Button
                        variant="danger"
                        size="sm"
                        disabled={busyEventId !== null}
                        onClick={() => onDelete(event)}
                      >
                        Delete
                      </Button>
                    )}
                    {event.status === EventStatus.PUBLISHED && editable && (
                      <Button
                        variant="danger"
                        size="sm"
                        disabled={busyEventId !== null}
                        onClick={() => onCancel(event)}
                      >
                        Cancel
                      </Button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

export default ManagedEventsTable;

import Avatar from "../../../shared/components/ui/Avatar";
import Badge from "../../../shared/components/ui/Badge";
import Button from "../../../shared/components/ui/Button";
import { formatDateTime, getFullName } from "../../../shared/utils/format";

/**
 * The attendees of an event: avatar and name, email, ticket code, check-in
 * time and a "Check in" button for the ones still at home.
 * @param {Object} props
 * @param {Object[]} props.attendees the page of attendees (camelCase, with `ticket`)
 * @param {boolean} props.busy true while a check-in runs (every button disabled)
 * @param {string|null} props.busyCode the ticket code being checked in (its button spins)
 * @param {(attendee: Object) => void} props.onCheckIn
 * @returns {JSX.Element}
 */
const AttendeesTable = ({ attendees, busy, busyCode, onCheckIn }) => {
  return (
    <div className="card table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th>Attendee</th>
            <th>Email</th>
            <th>Ticket code</th>
            <th>Checked in</th>
            <th className="text-end">Action</th>
          </tr>
        </thead>
        <tbody>
          {attendees.map((attendee) => (
            <tr key={attendee.id}>
              <td>
                <div className="user-cell">
                  <Avatar user={attendee} />
                  <span className="name-cell">{getFullName(attendee)}</span>
                </div>
              </td>
              <td>{attendee.email}</td>
              <td>
                <code className="code-chip">{attendee.ticket.code}</code>
              </td>
              <td>
                {attendee.ticket.checkedInAt ? (
                  <Badge color="green">
                    {formatDateTime(attendee.ticket.checkedInAt)}
                  </Badge>
                ) : (
                  <span className="small">Not yet</span>
                )}
              </td>
              <td className="text-end">
                {!attendee.ticket.checkedInAt && (
                  <Button
                    variant="success"
                    size="sm"
                    loading={busy && busyCode === attendee.ticket.code}
                    disabled={busy}
                    onClick={() => onCheckIn(attendee)}
                  >
                    Check in
                  </Button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default AttendeesTable;

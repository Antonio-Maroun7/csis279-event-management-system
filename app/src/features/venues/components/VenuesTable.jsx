import Button from "../../../shared/components/ui/Button";
import { formatNumber } from "../../../shared/utils/format";
import useAuth from "../../auth/context/useAuth";

/**
 * Admin table of venues. Each button only shows when the user has the
 * permission. A venue used by events cannot be deleted, so its Delete button
 * is disabled.
 * @param {{
 *   venues: Array,
 *   busyId: number|null,
 *   onEdit: (venue: Object) => void,
 *   onDelete: (venue: Object) => void
 * }} props busyId is the venue whose request is running (buttons disabled)
 * @returns {JSX.Element}
 */
const VenuesTable = ({ venues, busyId = null, onEdit, onDelete }) => {
  const { can } = useAuth();

  return (
    <div className="card table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th>Venue</th>
            <th>City</th>
            <th>Capacity</th>
            <th>Events</th>
            <th className="text-end">Actions</th>
          </tr>
        </thead>
        <tbody>
          {venues.map((venue) => {
            const inUse = venue.eventCount > 0;

            return (
              <tr key={venue.id}>
                <td>
                  <div className="name-cell">{venue.name}</div>
                  <div className="small">{venue.address}</div>
                </td>
                <td>{venue.city}</td>
                <td>{formatNumber(venue.maxCapacity)} seats</td>
                <td>
                  {inUse ? (
                    <span className="name-cell">
                      {venue.eventCount}{" "}
                      {venue.eventCount === 1 ? "event" : "events"}
                    </span>
                  ) : (
                    <span className="small">Not used yet</span>
                  )}
                </td>
                <td className="text-end">
                  <div className="table-actions">
                    {can("venues:update") && (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={busyId !== null}
                        onClick={() => onEdit(venue)}
                      >
                        Edit
                      </Button>
                    )}
                    {can("venues:delete") && (
                      <Button
                        variant="danger"
                        size="sm"
                        disabled={inUse || busyId !== null}
                        title={
                          inUse
                            ? "Used by events: it cannot be deleted"
                            : undefined
                        }
                        onClick={() => onDelete(venue)}
                      >
                        Delete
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

export default VenuesTable;

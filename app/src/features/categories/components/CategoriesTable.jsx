import Badge from "../../../shared/components/ui/Badge";
import Button from "../../../shared/components/ui/Button";
import useAuth from "../../auth/context/useAuth";
import { formatDate } from "../../../shared/utils/format";
import CategoryBadge from "./CategoryBadge";

/**
 * Admin table of categories. Each button only shows when the user has the
 * permission. A category used by events cannot be deleted, so its Delete
 * button is disabled (hide it instead).
 * @param {{
 *   categories: Array,
 *   busyId: number|null,
 *   onEdit: (category: Object) => void,
 *   onToggleActive: (category: Object) => void,
 *   onDelete: (category: Object) => void
 * }} props busyId is the category whose request is running (its buttons are disabled)
 * @returns {JSX.Element}
 */
const CategoriesTable = ({
  categories,
  busyId = null,
  onEdit,
  onToggleActive,
  onDelete,
}) => {
  const { can } = useAuth();

  return (
    <div className="card table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th>Category</th>
            <th>Status</th>
            <th>Events</th>
            <th>Created</th>
            <th className="text-end">Actions</th>
          </tr>
        </thead>
        <tbody>
          {categories.map((category) => {
            const inUse = category.eventCount > 0;
            const busy = busyId === category.id;

            return (
              <tr key={category.id}>
                <td>
                  <CategoryBadge category={category} />
                  {category.description && (
                    <div className="small">{category.description}</div>
                  )}
                </td>
                <td>
                  {category.isActive ? (
                    <Badge color="green">Active</Badge>
                  ) : (
                    <Badge color="amber">Hidden</Badge>
                  )}
                </td>
                <td>
                  {inUse ? (
                    <span className="name-cell">
                      {category.eventCount}{" "}
                      {category.eventCount === 1 ? "event" : "events"}
                    </span>
                  ) : (
                    <span className="small">Not used yet</span>
                  )}
                </td>
                <td>{formatDate(category.createdAt)}</td>
                <td className="text-end">
                  <div className="table-actions">
                    {can("categories:update") && (
                      <>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={busyId !== null}
                          onClick={() => onEdit(category)}
                        >
                          Edit
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          loading={busy}
                          disabled={busyId !== null}
                          title={
                            category.isActive
                              ? "New events can no longer use it"
                              : "New events can use it again"
                          }
                          onClick={() => onToggleActive(category)}
                        >
                          {category.isActive ? "Hide" : "Show"}
                        </Button>
                      </>
                    )}
                    {can("categories:delete") && (
                      <Button
                        variant="danger"
                        size="sm"
                        disabled={inUse || busyId !== null}
                        title={
                          inUse
                            ? "Used by events: hide it instead, or move the events to another category"
                            : undefined
                        }
                        onClick={() => onDelete(category)}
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

export default CategoriesTable;

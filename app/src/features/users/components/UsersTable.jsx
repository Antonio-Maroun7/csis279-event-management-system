import Avatar from "../../../shared/components/ui/Avatar";
import Badge from "../../../shared/components/ui/Badge";
import Button from "../../../shared/components/ui/Button";
import { formatDate, getFullName } from "../../../shared/utils/format";
import useAuth from "../../auth/context/useAuth";
import RoleBadge from "../../roles/components/RoleBadge";

/**
 * Admin table of users. Every action is only shown when the logged-in user has
 * its permission. Actions on the admin's own account are not hidden: the API
 * refuses them with a clear message, which the page shows.
 * @param {Object} props
 * @param {Array<Object>} props.users the rows
 * @param {number} props.currentUserId the logged-in user, marked "(you)"
 * @param {boolean} props.busy true while a request runs (disables the actions)
 * @param {(user: Object) => void} props.onEdit opens the edit dialog
 * @param {(user: Object) => void} props.onEditRoles opens the roles dialog
 * @param {(user: Object) => void} props.onResetTwoFactor opens the reset-2FA confirmation
 * @param {(user: Object) => void} props.onDelete opens the delete confirmation
 * @returns {JSX.Element}
 */
const UsersTable = ({
  users,
  currentUserId,
  busy,
  onEdit,
  onEditRoles,
  onResetTwoFactor,
  onDelete,
}) => {
  const { can } = useAuth();

  return (
    <div className="card table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th>User</th>
            <th>Roles</th>
            <th>2FA</th>
            <th>Joined</th>
            <th className="text-end">Actions</th>
          </tr>
        </thead>
        <tbody>
          {users.map((user) => {
            const isMe = user.id === currentUserId;

            return (
              <tr key={user.id}>
                <td>
                  <div className="user-cell">
                    <Avatar user={user} />
                    <div>
                      <div className="name-cell">
                        {getFullName(user)}{" "}
                        {isMe && <span className="small">(you)</span>}
                      </div>
                      <div className="small">{user.email}</div>
                    </div>
                  </div>
                </td>
                <td>
                  <div className="badge-row">
                    {user.roles.length === 0 ? (
                      <span className="small">No role</span>
                    ) : (
                      user.roles.map((role) => (
                        <RoleBadge key={role.id} role={role} />
                      ))
                    )}
                  </div>
                </td>
                <td>
                  <Badge color={user.twoFactorEnabled ? "green" : "slate"}>
                    {user.twoFactorEnabled ? "On" : "Off"}
                  </Badge>
                </td>
                <td>{formatDate(user.createdAt)}</td>
                <td className="text-end">
                  <div className="table-actions">
                    {can("users:update") && (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={busy}
                        onClick={() => onEdit(user)}
                      >
                        Edit
                      </Button>
                    )}
                    {can("roles:manage") && (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={busy}
                        onClick={() => onEditRoles(user)}
                      >
                        Roles
                      </Button>
                    )}
                    {can("users:reset_two_factor") && user.twoFactorEnabled && (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={busy}
                        onClick={() => onResetTwoFactor(user)}
                      >
                        Reset 2FA
                      </Button>
                    )}
                    {can("users:delete") && (
                      <Button
                        variant="danger"
                        size="sm"
                        disabled={busy}
                        onClick={() => onDelete(user)}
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

export default UsersTable;

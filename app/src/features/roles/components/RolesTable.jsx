import Badge from "../../../shared/components/ui/Badge";
import Button from "../../../shared/components/ui/Button";
import useAuth from "../../auth/context/useAuth";
import RoleBadge from "./RoleBadge";

/**
 * Table of roles: name, description, number of users and the system / default
 * badges. Everybody with roles:read can open a role; changing and deleting
 * need roles:manage. Built-in roles keep their Delete button on purpose: the
 * API refuses and its message is shown.
 * @param {Object} props
 * @param {Array<Object>} props.roles the rows
 * @param {boolean} props.busy true while a request runs (disables the actions)
 * @param {(role: Object) => void} props.onOpen opens the role dialog
 * @param {(role: Object) => void} props.onDelete opens the delete confirmation
 * @returns {JSX.Element}
 */
const RolesTable = ({ roles, busy, onOpen, onDelete }) => {
  const { can } = useAuth();
  const canManage = can("roles:manage");

  return (
    <div className="card table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th>Role</th>
            <th>Description</th>
            <th>Users</th>
            <th>Permissions</th>
            <th className="text-end">Actions</th>
          </tr>
        </thead>
        <tbody>
          {roles.map((role) => (
            <tr key={role.id}>
              <td>
                <div className="badge-row">
                  <RoleBadge role={role} />
                  {role.isSystem && <Badge color="amber">System</Badge>}
                  {role.isDefault && <Badge color="green">Default</Badge>}
                </div>
              </td>
              <td>{role.description || "—"}</td>
              <td>{role.userCount}</td>
              <td>{role.permissions.length}</td>
              <td className="text-end">
                <div className="table-actions">
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() => onOpen(role)}
                  >
                    {canManage && !role.isSystem ? "Edit" : "View"}
                  </Button>
                  {canManage && (
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={busy}
                      onClick={() => onDelete(role)}
                    >
                      Delete
                    </Button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default RolesTable;

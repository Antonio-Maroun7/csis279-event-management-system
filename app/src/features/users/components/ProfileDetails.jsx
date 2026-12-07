import { ROLE_LABELS } from "../../../shared/config/roles";
import { formatDate } from "../../../shared/utils/format";

/**
 * Read-only list of the account information (label / value rows).
 * @param {Object} props
 * @param {Object} props.user the logged-in user (with `roles`)
 * @returns {JSX.Element}
 */
const ProfileDetails = ({ user }) => {
  // a user can have several roles, including ones an admin created
  const roleNames = user.roles
    .map((role) => ROLE_LABELS[role.name.toLowerCase()] ?? role.name)
    .join(", ");

  const rows = [
    ["First name", user.firstName],
    ["Last name", user.lastName],
    ["Email", user.email],
    ["Role", roleNames],
    ["Member since", formatDate(user.createdAt)],
  ];

  return (
    <div>
      {rows.map(([label, value]) => (
        <div className="kv" key={label}>
          <b>{label}</b>
          <span>{value}</span>
        </div>
      ))}
    </div>
  );
};

export default ProfileDetails;

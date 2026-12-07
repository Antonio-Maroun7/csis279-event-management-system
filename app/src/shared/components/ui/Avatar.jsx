import { getInitials } from "../../utils/format";

/**
 * Square avatar with the user's initials.
 * @param {Object} props
 * @param {{ firstName: string, lastName: string }} [props.user] a user as sent by the API
 * @param {"sm"|"lg"} [props.size] sm: topbar / tables, lg: profile page
 * @returns {JSX.Element}
 */
const Avatar = ({ user, size = "sm" }) => {
  const initials = getInitials(user?.firstName, user?.lastName);
  return (
    <span
      className={size === "lg" ? "profile-avatar" : "avatar"}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
};

export default Avatar;

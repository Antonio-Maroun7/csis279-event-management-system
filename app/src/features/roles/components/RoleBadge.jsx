import Badge from "../../../shared/components/ui/Badge";
import { ROLE_COLORS } from "../../../shared/config/roles";

/**
 * A role name as a coloured badge; roles an admin created get a neutral colour.
 * @param {{ role: { name: string } }} props the role (anything with a `name`)
 * @returns {JSX.Element}
 */
const RoleBadge = ({ role }) => (
  <Badge color={ROLE_COLORS[role.name.toLowerCase()] ?? "slate"}>
    {role.name}
  </Badge>
);

export default RoleBadge;

/**
 * Search box + role filter above the users table.
 * @param {Object} props
 * @param {string} props.search the text in the search box
 * @param {string} props.roleId the selected role id ("" = all roles)
 * @param {Array<{ id: number, name: string }>|null} props.roles the roles for the
 *   select; null hides the select (the user can't read roles)
 * @param {(value: string) => void} props.onSearchChange
 * @param {(value: string) => void} props.onRoleChange
 * @returns {JSX.Element}
 */
const UserFilters = ({
  search,
  roleId,
  roles,
  onSearchChange,
  onRoleChange,
}) => {
  return (
    <div className="toolbar">
      <div className="search">
        <input
          className="input"
          type="search"
          placeholder="Search by name or email"
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          aria-label="Search users"
        />
      </div>
      {roles && (
        <select
          className="select select-auto"
          value={roleId}
          onChange={(event) => onRoleChange(event.target.value)}
          aria-label="Filter by role"
        >
          <option value="">All roles</option>
          {roles.map((role) => (
            <option key={role.id} value={role.id}>
              {role.name}
            </option>
          ))}
        </select>
      )}
    </div>
  );
};

export default UserFilters;

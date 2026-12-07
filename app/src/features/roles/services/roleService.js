import graphqlFetch from "../../../shared/api/graphqlFetch";

// a role with its permission codes
const ROLE_FIELDS = `
  id name description isDefault isSystem userCount permissions
`;

/**
 * query roles: every role (needs roles:read).
 * @returns {Promise<Array<{ id: number, name: string, description: string|null,
 *   isDefault: boolean, isSystem: boolean, userCount: number, permissions: string[] }>>}
 */
export const getRoles = async () => {
  const data = await graphqlFetch(`query Roles { roles { ${ROLE_FIELDS} } }`);
  return data.roles;
};

/**
 * query permissions: every permission a role can be given (needs roles:read).
 * @returns {Promise<Array<{ id: number, code: string, description: string|null }>>}
 */
export const getPermissions = async () => {
  const data = await graphqlFetch(
    `query Permissions { permissions { id code description } }`,
  );
  return data.permissions;
};

/**
 * mutation createRole (needs roles:manage).
 * @param {{ name: string, description?: string, isDefault?: boolean, permissions: string[] }} input
 * @returns {Promise<Object>} the new role
 */
export const createRole = async (input) => {
  const data = await graphqlFetch(
    `mutation CreateRole($input: RoleInput!) {
      createRole(input: $input) { ${ROLE_FIELDS} }
    }`,
    { input },
  );
  return data.createRole;
};

/**
 * mutation updateRole: replaces the fields and the permission list.
 * @param {number} id
 * @param {{ name: string, description?: string, isDefault?: boolean, permissions: string[] }} input
 * @returns {Promise<Object>} the updated role
 * @throws {ApiError} CONFLICT for a built-in role or a name already used
 */
export const updateRole = async (id, input) => {
  const data = await graphqlFetch(
    `mutation UpdateRole($id: Int!, $input: RoleInput!) {
      updateRole(id: $id, input: $input) { ${ROLE_FIELDS} }
    }`,
    { id, input },
  );
  return data.updateRole;
};

/**
 * mutation deleteRole.
 * @param {number} id
 * @returns {Promise<boolean>} true
 * @throws {ApiError} CONFLICT for a built-in role or one still given to users
 */
export const deleteRole = async (id) => {
  const data = await graphqlFetch(
    `mutation DeleteRole($id: Int!) { deleteRole(id: $id) }`,
    { id },
  );
  return data.deleteRole;
};

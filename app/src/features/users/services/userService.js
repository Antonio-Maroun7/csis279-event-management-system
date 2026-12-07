import graphqlFetch from "../../../shared/api/graphqlFetch";
import { compactFilter } from "../../../shared/utils/format";

// a user as the admin pages show it
const USER_FIELDS = `
  id firstName lastName email twoFactorEnabled createdAt updatedAt
  roles { id name }
`;

// the same user as the session knows it (what changeMyPassword returns)
const SESSION_USER = `
  id firstName lastName email twoFactorEnabled createdAt
  roles { id name }
  permissions
`;

// ── Logged-in user ───────────────────────────────────────────

/**
 * mutation updateMyProfile: changes the logged-in user's first and last name.
 * @param {{ firstName: string, lastName: string }} input
 * @returns {Promise<Object>} the updated user
 */
export const updateMyProfile = async (input) => {
  const data = await graphqlFetch(
    `mutation UpdateMyProfile($input: ProfileInput!) {
      updateMyProfile(input: $input) { ${USER_FIELDS} }
    }`,
    { input },
  );
  return data.updateMyProfile;
};

/**
 * mutation changeMyPassword: the old token stops working, so the answer
 * carries a NEW token and the session user that must replace it.
 * @param {{ currentPassword: string, newPassword: string }} input
 * @returns {Promise<{ token: string, user: Object }>}
 */
export const changeMyPassword = async (input) => {
  const data = await graphqlFetch(
    `mutation ChangeMyPassword($input: ChangePasswordInput!) {
      changeMyPassword(input: $input) { token user { ${SESSION_USER} } }
    }`,
    { input },
  );
  return data.changeMyPassword;
};

// ── Admin ────────────────────────────────────────────────────

/**
 * query users: one page of users (needs users:read).
 * @param {{ search?: string, roleId?: number, page?: number, limit?: number }} [filter]
 * @returns {Promise<{ items: Object[], page: number, limit: number, total: number, totalPages: number }>}
 */
export const getUsers = async (filter = {}) => {
  const data = await graphqlFetch(
    `query Users($filter: UserFilterInput) {
      users(filter: $filter) {
        items { ${USER_FIELDS} }
        page limit total totalPages
      }
    }`,
    { filter: compactFilter(filter) },
  );
  return data.users;
};

/**
 * mutation createUser: the database gives the new account the default role.
 * @param {{ firstName: string, lastName: string, email: string, password: string }} input
 * @returns {Promise<Object>} the new user
 */
export const createUser = async (input) => {
  const data = await graphqlFetch(
    `mutation CreateUser($input: CreateUserInput!) {
      createUser(input: $input) { ${USER_FIELDS} }
    }`,
    { input },
  );
  return data.createUser;
};

/**
 * mutation updateUser: first name, last name and email of any user.
 * @param {number} id
 * @param {{ firstName: string, lastName: string, email: string }} input
 * @returns {Promise<Object>} the updated user
 */
export const updateUser = async (id, input) => {
  const data = await graphqlFetch(
    `mutation UpdateUser($id: Int!, $input: UserInput!) {
      updateUser(id: $id, input: $input) { ${USER_FIELDS} }
    }`,
    { id, input },
  );
  return data.updateUser;
};

/**
 * mutation deleteUser.
 * @param {number} id
 * @returns {Promise<boolean>} true
 * @throws {ApiError} CONFLICT for your own account or a user with events / registrations
 */
export const deleteUser = async (id) => {
  const data = await graphqlFetch(
    `mutation DeleteUser($id: Int!) { deleteUser(id: $id) }`,
    { id },
  );
  return data.deleteUser;
};

/**
 * mutation updateUserRoles: replaces all the roles of a user (needs roles:manage).
 * @param {number} id
 * @param {number[]} roleIds
 * @returns {Promise<Object>} the user with the new roles
 */
export const updateUserRoles = async (id, roleIds) => {
  const data = await graphqlFetch(
    `mutation UpdateUserRoles($id: Int!, $input: UserRolesInput!) {
      updateUserRoles(id: $id, input: $input) { ${USER_FIELDS} }
    }`,
    { id, input: { roleIds } },
  );
  return data.updateUserRoles;
};

/**
 * mutation resetUserTwoFactor: an admin turns off another user's 2FA.
 * @param {number} id
 * @returns {Promise<Object>} the user, now with twoFactorEnabled: false
 */
export const resetUserTwoFactor = async (id) => {
  const data = await graphqlFetch(
    `mutation ResetUserTwoFactor($id: Int!) {
      resetUserTwoFactor(id: $id) { ${USER_FIELDS} }
    }`,
    { id },
  );
  return data.resetUserTwoFactor;
};

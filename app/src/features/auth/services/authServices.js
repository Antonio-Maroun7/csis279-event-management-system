import graphqlFetch from "../../../shared/api/graphqlFetch";

// the logged-in user: profile, roles and the permission codes the UI uses
// to hide what they can't do (the API checks every request itself)
const SESSION_USER = `
  id firstName lastName email twoFactorEnabled createdAt
  roles { id name }
  permissions
`;

// what login, register and verifyTwoFactorLogin return
const AUTH_PAYLOAD = `
  token requiresTwoFactor twoFactorToken usedBackupCode backupCodesLeft
  user { ${SESSION_USER} }
`;

/**
 * mutation register: creates an attendee account and logs it in.
 * @param {{ firstName: string, lastName: string, email: string, password: string }} input
 * @returns {Promise<{ token: string, user: Object }>}
 */
export const register = async (input) => {
  const data = await graphqlFetch(
    `mutation Register($input: RegisterInput!) {
      register(input: $input) { ${AUTH_PAYLOAD} }
    }`,
    { input },
  );
  return data.register;
};

/**
 * mutation login: step 1. For a 2FA account there is no token yet, only
 * requiresTwoFactor: true and a short-lived twoFactorToken.
 * @param {string} email
 * @param {string} password
 * @returns {Promise<{ token?: string, user?: Object, requiresTwoFactor: boolean, twoFactorToken?: string }>}
 */
export const login = async (email, password) => {
  const data = await graphqlFetch(
    `mutation Login($input: LoginInput!) {
      login(input: $input) { ${AUTH_PAYLOAD} }
    }`,
    { input: { email, password } },
  );
  return data.login;
};

/**
 * mutation verifyTwoFactorLogin: step 2 for 2FA accounts.
 * @param {string} twoFactorToken returned by login
 * @param {string} code the 6-digit code or a backup code
 * @returns {Promise<{ token: string, user: Object, usedBackupCode: boolean, backupCodesLeft: number|null }>}
 */
export const verifyTwoFactorLogin = async (twoFactorToken, code) => {
  const data = await graphqlFetch(
    `mutation VerifyTwoFactorLogin($input: VerifyTwoFactorLoginInput!) {
      verifyTwoFactorLogin(input: $input) { ${AUTH_PAYLOAD} }
    }`,
    { input: { twoFactorToken, code } },
  );
  return data.verifyTwoFactorLogin;
};

/**
 * query me: the logged-in user (restores the session after a refresh).
 * @returns {Promise<Object>}
 */
export const getCurrentUser = async () => {
  const data = await graphqlFetch(`query Me { me { ${SESSION_USER} } }`);
  return data.me;
};

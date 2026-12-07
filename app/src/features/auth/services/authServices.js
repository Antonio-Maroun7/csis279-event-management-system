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
 * mutation faceLoginChallenge: starts a "sign in with face". The answer says
 * which way to turn the head for photo 2 (the user's own LEFT or RIGHT); the
 * token is valid 2 minutes and works once.
 * @returns {Promise<{ challengeToken: string, direction: "LEFT"|"RIGHT", expiresInSeconds: number }>}
 * @throws {ApiError} TOO_MANY_REQUESTS (5 per minute from this address)
 */
export const faceLoginChallenge = async () => {
  const data = await graphqlFetch(
    `mutation FaceLoginChallenge {
      faceLoginChallenge { challengeToken direction expiresInSeconds }
    }`,
  );
  return data.faceLoginChallenge;
};

/**
 * mutation loginWithFace: step 1 with the face instead of the password.
 * Answers exactly like login (a session, or the 2FA step).
 * @param {{ email: string, challengeToken: string, frontImage: string, turnedImage: string }} input
 *   the typed email, the challenge, and the two photos (data URLs)
 * @returns {Promise<{ token?: string, user?: Object, requiresTwoFactor: boolean, twoFactorToken?: string }>}
 * @throws {ApiError} UNAUTHENTICATED "Face sign-in failed. Try again or use your password."
 *   (every account-related failure), BAD_REQUEST (a photo problem, e.g. "No face found in the photo"),
 *   TOO_MANY_REQUESTS (the email is locked, or too many tries from this address),
 *   SERVICE_UNAVAILABLE (face recognition is down)
 */
export const loginWithFace = async (input) => {
  const data = await graphqlFetch(
    `mutation LoginWithFace($input: FaceLoginInput!) {
      loginWithFace(input: $input) { ${AUTH_PAYLOAD} }
    }`,
    { input },
  );
  return data.loginWithFace;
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

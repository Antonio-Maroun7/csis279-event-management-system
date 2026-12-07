const TOKEN_KEY = "token";

// fired when the API rejects the token, so the app can send the user back to login
export const SESSION_EXPIRED_EVENT = "auth:session-expired";

/**
 * Storage can be blocked (private mode, disabled cookies), so never let it throw.
 * @param {Storage} storage localStorage or sessionStorage
 * @returns {string|null} the saved token
 */
const readToken = (storage) => {
  try {
    return storage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
};

/**
 * @returns {string|null} the login token, from either storage
 */
export const getToken = () =>
  readToken(localStorage) || readToken(sessionStorage);

/**
 * Saves the token, or removes it when token is null.
 * @param {string|null} token the token returned by login / register
 * @param {boolean} remember true -> localStorage (stays after closing the browser),
 *   false -> sessionStorage (removed when the tab is closed)
 */
export const setToken = (token, remember = true) => {
  try {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);

    if (token) {
      (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, token);
    }
  } catch {
    // the user just stays logged in for this page only
  }
};

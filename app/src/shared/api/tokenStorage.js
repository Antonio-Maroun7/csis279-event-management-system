const TOKEN_KEY = "token";

/** The key under which the token is saved (also what the "storage" event reports). */
export { TOKEN_KEY };

/** Window event fired when the API rejects the token, so the app can send the user back to login. */
export const SESSION_EXPIRED_EVENT = "auth:session-expired";

/**
 * Window event fired every time the saved token is replaced or removed (login,
 * logout, new token after a password change), so the WebSocket reconnects as the right user.
 */
export const TOKEN_CHANGED_EVENT = "auth:token-changed";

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
 * @returns {boolean} true when the token is in localStorage ("remember me"),
 *   false when it is in sessionStorage or missing
 */
export const isTokenRemembered = () => Boolean(readToken(localStorage));

/**
 * Saves the token, or removes it when token is null. Announces the change with
 * TOKEN_CHANGED_EVENT.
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

  window.dispatchEvent(new Event(TOKEN_CHANGED_EVENT));
};

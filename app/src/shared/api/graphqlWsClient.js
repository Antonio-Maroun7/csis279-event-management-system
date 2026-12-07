import { createClient } from "graphql-ws";
import { getToken, TOKEN_CHANGED_EVENT } from "./tokenStorage";

// same address as graphqlFetch: http -> ws, https -> wss, + /graphql
const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3000/api";
const WS_URL = `${API_URL.replace(/^http/, "ws")}/graphql`;

// the API closes the socket with these codes when the token is refused:
// retrying with the same token would fail again
const AUTH_CLOSE_CODES = [4401, 4403];

const MAX_RETRY_DELAY_MS = 30_000;

let client = null;
const resetListeners = new Set();

/**
 * Waits before a reconnection attempt: 1s, 2s, 4s... up to 30s, plus a random
 * part so that many tabs don't reconnect at the same moment.
 * @param {number} retries how many attempts already failed
 * @returns {Promise<void>}
 */
const retryWait = async (retries) => {
  const delay = Math.min(1000 * 2 ** retries, MAX_RETRY_DELAY_MS);
  await new Promise((resolve) =>
    setTimeout(resolve, delay + Math.random() * 1000),
  );
};

/**
 * The shared graphql-ws client, created on first use. It is lazy: the socket
 * opens with the first subscription and closes with the last one. The token is
 * read each time the socket connects (also after an automatic reconnection),
 * never when this file loads.
 * @returns {import("graphql-ws").Client}
 */
export const getGraphqlWsClient = () => {
  if (!client) {
    client = createClient({
      url: WS_URL,
      lazy: true,
      connectionParams: () => {
        const token = getToken();
        return token ? { Authorization: `Bearer ${token}` } : {};
      },
      retryAttempts: Infinity,
      retryWait,
      shouldRetry: (errorOrCloseEvent) =>
        !AUTH_CLOSE_CODES.includes(errorOrCloseEvent?.code),
    });
  }
  return client;
};

/**
 * Closes the socket and forgets the client, so the next subscription opens a
 * new one with the current token: a new user never receives the stream of the
 * previous one. Running subscriptions complete, and the listeners registered
 * with onGraphqlWsReset are called so they can subscribe again if they still
 * should. Called automatically whenever the saved token changes.
 */
export const resetGraphqlWsClient = () => {
  const previous = client;
  client = null;
  // dispose() returns a promise that never rejects in practice; nothing to wait for
  void previous?.dispose();
  resetListeners.forEach((listener) => listener());
};

/**
 * @param {() => void} listener called after the client was reset
 * @returns {() => void} a function that removes the listener
 */
export const onGraphqlWsReset = (listener) => {
  resetListeners.add(listener);
  return () => resetListeners.delete(listener);
};

// login, logout, a new token after a password change, a refused token:
// every one of them ends the previous socket
window.addEventListener(TOKEN_CHANGED_EVENT, resetGraphqlWsClient);

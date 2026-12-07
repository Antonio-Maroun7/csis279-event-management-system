import ApiError from "./ApiError";
import { getToken, setToken, SESSION_EXPIRED_EVENT } from "./tokenStorage";

// set in app/.env: the NestJS API, e.g. http://localhost:3000/api
const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3000/api";
const GRAPHQL_URL = `${API_URL}/graphql`;

/**
 * Sends one GraphQL operation with the login token and returns its `data`.
 *
 * GraphQL answers 200 even when something fails, so the errors are read from
 * the body and thrown as an ApiError with the server's message and its code
 * (BAD_REQUEST, UNAUTHENTICATED, FORBIDDEN, NOT_FOUND, CONFLICT, TOO_MANY_REQUESTS).
 *
 * Example:
 *   const data = await graphqlFetch(
 *     `query Event($id: Int!) { event(id: $id) { id title } }`,
 *     { id: 5 },
 *   );
 *   data.event.title
 *
 * @param {string} query the GraphQL query or mutation
 * @param {Object} [variables] the values of its $variables
 * @returns {Promise<Object>} the `data` of the answer
 * @throws {ApiError} when the server can't be reached or answers with errors
 */
const graphqlFetch = async (query, variables = {}) => {
  const token = getToken();

  let response;
  try {
    response = await fetch(GRAPHQL_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: JSON.stringify({ query, variables }),
    });
  } catch {
    throw new ApiError("Cannot reach the server. Is the API running?");
  }

  let body;
  try {
    body = await response.json();
  } catch {
    throw new ApiError("Request failed", response.status);
  }

  if (body.errors?.length) {
    const code = body.errors[0].extensions?.code ?? null;

    // the saved token was refused (expired, password changed, account deleted):
    // send the user back to the login page. Only when the token is still the one
    // this request sent: an older request answered late must not end a newer session
    if (
      token &&
      getToken() === token &&
      body.errors.some((error) => error.extensions?.code === "UNAUTHENTICATED")
    ) {
      setToken(null);
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    }

    const message = body.errors.map((error) => error.message).join(". ");
    throw new ApiError(message, response.status, {}, code);
  }

  return body.data;
};

export default graphqlFetch;

import ApiError from "./ApiError";
import handleResponse from "./handleResponse";
import { getToken, setToken, SESSION_EXPIRED_EVENT } from "./tokenStorage";

// the old Express REST API: removed once every feature uses graphqlFetch
const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3000/api";

/**
 * fetch wrapper used by every service:
 * - prefixes the API base URL
 * - sends the JSON body and the login token
 * - returns the parsed JSON or throws an ApiError
 *
 * Example: apiFetch("/users/me", { method: "PUT", body: { first_name: "Antonio" } })
 */
const apiFetch = async (path, { body, headers, ...options } = {}) => {
  const token = getToken();
  const hasBody = body !== undefined;

  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: {
        ...(hasBody && { "Content-Type": "application/json" }), // add the Content-Type header if there is a body
        ...(token && { Authorization: `Bearer ${token}` }), // add the Authorization header if the token exists
        ...headers,
      },
      body: hasBody ? JSON.stringify(body) : undefined, // stringify the body if it exists
    });
  } catch {
    throw new ApiError("Cannot reach the server. Is the API running?");
  }

  if (response.status === 401 && token) {
    setToken(null);
    window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
  }

  return handleResponse(response);
};

export default apiFetch;

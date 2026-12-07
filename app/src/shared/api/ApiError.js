/**
 * Error thrown by graphqlFetch when a request fails.
 * - status: HTTP status code (0 when the server can't be reached)
 * - fieldErrors: { firstName: "First name is required", ... } when a form
 *   wants to show messages per field (empty for GraphQL answers)
 * - code: the GraphQL error code: BAD_REQUEST, UNAUTHENTICATED, FORBIDDEN,
 *   NOT_FOUND, CONFLICT, TOO_MANY_REQUESTS, SERVICE_UNAVAILABLE
 *   (null when the server could not be reached)
 */
class ApiError extends Error {
  /**
   * @param {string} message shown to the user
   * @param {number} [status] HTTP status code
   * @param {Object} [fieldErrors] message per form field
   * @param {string|null} [code] GraphQL error code
   */
  constructor(message, status = 0, fieldErrors = {}, code = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.fieldErrors = fieldErrors;
    this.code = code;
  }
}

export default ApiError;

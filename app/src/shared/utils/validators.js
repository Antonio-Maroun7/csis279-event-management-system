/**
 * Client-side validation rules. They mirror the backend rules so the user
 * sees the problem before the request is sent (the backend still checks again).
 * Each rule returns an error message, or undefined when the value is valid.
 */

/**
 * @param {*} value the field value
 * @param {string} label the field name shown in the message
 * @returns {string|undefined} "<label> is required" when empty
 */
export const required = (value, label) =>
  !String(value ?? "").trim() ? `${label} is required` : undefined;

/**
 * @param {*} value the field value (trimmed before counting)
 * @param {number} max the maximum number of characters
 * @param {string} label the field name shown in the message
 * @returns {string|undefined} the message when the value is too long
 */
export const maxLength = (value, max, label) =>
  String(value ?? "").trim().length > max
    ? `${label} must be at most ${max} characters`
    : undefined;

/**
 * @param {string} value the email typed by the user
 * @returns {string|undefined} the message when it is empty or not an email
 */
export const email = (value) => {
  if (!String(value ?? "").trim()) return "Email is required";
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
    ? undefined
    : "Email is not valid";
};

/**
 * Same rules as the API: 8-72 characters, at least one letter and one number.
 * @param {string} value the password typed by the user
 * @returns {string|undefined} the first rule it breaks
 */
export const password = (value) => {
  if (!value) return "Password is required";
  if (value.length < 8 || value.length > 72)
    return "Password must be between 8 and 72 characters";
  if (!/[A-Za-z]/.test(value))
    return "Password must contain at least one letter";
  if (!/[0-9]/.test(value)) return "Password must contain at least one number";
  return undefined;
};

/**
 * Keeps only the fields that have an error.
 * @param {Object<string, string|undefined>} errors
 * @returns {Object<string, string>}
 */
export const collectErrors = (errors) =>
  Object.fromEntries(
    Object.entries(errors).filter(([, message]) => Boolean(message)),
  );

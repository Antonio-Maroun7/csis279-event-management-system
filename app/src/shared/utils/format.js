/**
 * Small display helpers shared by all features.
 */

/**
 * "Sara Haddad" -> "SH"
 * @param {string} [firstName]
 * @param {string} [lastName]
 * @returns {string} the two initials, or "?" when both names are empty
 */
export const getInitials = (firstName = "", lastName = "") =>
  `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase() || "?";

/**
 * @param {{ firstName: string, lastName: string }|null} [user] a user as sent by the API
 * @returns {string} "Sara Haddad", or "" when there is no user
 */
export const getFullName = (user) =>
  user ? `${user.firstName} ${user.lastName}` : "";

/**
 * "10 Nov 2026" (in the user's own time zone)
 * @param {string|Date} value
 * @returns {string} the date, or "—" when empty
 */
export const formatDate = (value) => {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
};

/**
 * "10:00 AM" (in the user's own time zone)
 * @param {string|Date} value
 * @returns {string}
 */
export const formatTime = (value) => {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
};

/**
 * "Tue, 10 Nov 2026 • 10:00 AM"
 * @param {string|Date} value
 * @returns {string}
 */
export const formatDateTime = (value) => {
  if (!value) return "—";
  const date = new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
  return `${date} • ${formatTime(value)}`;
};

/**
 * 12500 -> "12,500"
 * @param {number} value
 * @returns {string}
 */
export const formatNumber = (value) =>
  new Intl.NumberFormat("en-US").format(Number(value) || 0);

/**
 * Removes the empty values of a list filter before it is sent to the API:
 * "" means "no filter" in the UI (e.g. "All statuses"), but the API would
 * refuse "" for an enum (status) or a number (categoryId).
 * @param {Object} [filter] the filter of a list page
 * @returns {Object} the same filter without "", null and undefined values
 */
export const compactFilter = (filter = {}) =>
  Object.fromEntries(
    Object.entries(filter).filter(
      ([, value]) => value !== "" && value !== null && value !== undefined,
    ),
  );

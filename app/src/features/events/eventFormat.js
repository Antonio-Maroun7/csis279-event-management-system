/**
 * Display helpers used by the event components.
 * The API's enums are UPPERCASE: EventStatus.DRAFT, PUBLISHED, CANCELLED, COMPLETED.
 */

/** The values of the API's EventStatus enum. */
export const EventStatus = {
  DRAFT: "DRAFT",
  PUBLISHED: "PUBLISHED",
  CANCELLED: "CANCELLED",
  COMPLETED: "COMPLETED",
};

/**
 * 0 -> "Free", 10 -> "$10", 12.5 -> "$12.50"
 * @param {number} price
 * @returns {string}
 */
export const formatPrice = (price) => {
  const value = Number(price) || 0;
  if (value === 0) return "Free";
  return Number.isInteger(value) ? `$${value}` : `$${value.toFixed(2)}`;
};

/**
 * Day and short month for the date box on the event cover: { day: "24", month: "OCT" }
 * @param {string|Date} value
 * @returns {{ day: string, month: string }}
 */
export const getDateParts = (value) => {
  const date = new Date(value);
  return {
    day: String(date.getDate()).padStart(2, "0"),
    month: date.toLocaleString("en-US", { month: "short" }).toUpperCase(),
  };
};

/**
 * Percentage of seats taken, for the progress bar (0-100).
 * @param {{ seatsTaken: number, capacity: number }} event
 * @returns {number}
 */
export const getSeatsPercent = ({ seatsTaken, capacity }) =>
  capacity > 0 ? Math.min(100, Math.round((seatsTaken / capacity) * 100)) : 0;

/** Badge color and label for each event status. */
export const EVENT_STATUS = {
  [EventStatus.DRAFT]: { label: "Draft", color: "slate" },
  [EventStatus.PUBLISHED]: { label: "Published", color: "green" },
  [EventStatus.CANCELLED]: { label: "Cancelled", color: "red" },
  [EventStatus.COMPLETED]: { label: "Completed", color: "blue" },
};

/**
 * ISO date from the API -> value of an <input type="datetime-local">
 * ("2026-11-10T10:00", in the user's own time zone).
 * @param {string} iso
 * @returns {string}
 */
export const toDateTimeLocal = (iso) => {
  if (!iso) return "";
  const date = new Date(iso);
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

/**
 * Value of an <input type="datetime-local"> -> ISO date WITH the user's time
 * zone ("2026-12-20T18:00" -> "2026-12-20T18:00:00+02:00"). The input has no
 * zone, and the API must not guess it: the user typed their own local time.
 * @param {string} value "YYYY-MM-DDTHH:mm" (local time)
 * @returns {string} the ISO date with the offset, e.g. "+02:00"
 */
export const toIsoWithTimezone = (value) => {
  const date = new Date(value);
  // the offset of THAT date (daylight saving), in minutes east of UTC
  const offset = -date.getTimezoneOffset();
  const sign = offset >= 0 ? "+" : "-";
  const pad = (n) => String(Math.floor(Math.abs(n))).padStart(2, "0");
  return `${value.length === 16 ? `${value}:00` : value}${sign}${pad(offset / 60)}:${pad(offset % 60)}`;
};

/**
 * true when the organizer can still edit, publish or cancel the event.
 * @param {{ status: string, isPast: boolean }} event
 * @returns {boolean}
 */
export const isEditable = (event) =>
  [EventStatus.DRAFT, EventStatus.PUBLISHED].includes(event.status) &&
  !event.isPast;

/**
 * true while attendees can still take or give back a seat: the event is
 * published and has not started yet (the database enforces the same rule).
 * @param {{ status: string, startTime: string }} event
 * @returns {boolean}
 */
export const isOpenForRegistration = (event) =>
  event.status === EventStatus.PUBLISHED &&
  new Date(event.startTime) > new Date();

/**
 * Hint under the "Upcoming" stat: "Next event today", "Next in 6 days"...
 * @param {string|null} nextStartTime
 * @returns {string}
 */
export const formatNextEvent = (nextStartTime) => {
  if (!nextStartTime) return "Nothing scheduled";

  const startOfDay = (value) => {
    const date = new Date(value);
    date.setHours(0, 0, 0, 0);
    return date;
  };
  const days = Math.round(
    (startOfDay(nextStartTime) - startOfDay(new Date())) / 86400000,
  );

  if (days <= 0) return "Next event today";
  if (days === 1) return "Next event tomorrow";
  return `Next in ${days} days`;
};

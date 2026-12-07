/**
 * CSV export of an event's attendees (Attendees page, "Export CSV").
 * Pure functions, so they are unit-tested without a browser.
 */

/** Byte Order Mark: tells Excel the file is UTF-8 (accents, Arabic names). */
export const BOM = "﻿";

/** The columns of the file, in order. */
export const CSV_HEADERS = [
  "First name",
  "Last name",
  "Email",
  "Ticket code",
  "Registered at",
  "Checked in at",
];

/**
 * One CSV cell, safe for Excel:
 * - a value starting with = + - @ (or a tab / carriage return) gets a leading
 *   apostrophe, so a spreadsheet never runs it as a formula (CSV injection);
 * - a value with a quote, comma or line break is quoted, quotes doubled.
 * @param {*} value the value (null / undefined become an empty cell)
 * @returns {string} the cell as it goes in the file
 */
export const csvCell = (value) => {
  let text = value == null ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/**
 * @param {string|null|undefined} iso an ISO date from the API
 * @returns {string} "2026-12-20 18:05" in the user's time zone, or "" when empty
 */
export const formatCsvDate = (iso) => {
  if (!iso) return "";
  const date = new Date(iso);
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

/**
 * Builds the whole file.
 * @param {Array<{ firstName: string, lastName: string, email: string,
 *   registeredAt: string, ticket: { code: string, checkedInAt: string|null } }>} attendees
 *   the rows (every page of eventAttendees)
 * @returns {string} the CSV text: BOM, header line, one line per attendee, CRLF line ends
 */
export const buildAttendeesCsv = (attendees) => {
  const lines = [
    CSV_HEADERS,
    ...attendees.map((attendee) => [
      attendee.firstName,
      attendee.lastName,
      attendee.email,
      attendee.ticket?.code,
      formatCsvDate(attendee.registeredAt),
      formatCsvDate(attendee.ticket?.checkedInAt),
    ]),
  ];
  return (
    BOM +
    lines.map((cells) => cells.map(csvCell).join(",")).join("\r\n") +
    "\r\n"
  );
};

/**
 * "Tech Meetup: AI & You!" -> "tech-meetup-ai-you"
 * @param {string} text the event title
 * @returns {string} lowercase letters, digits and dashes ("event" when nothing is left)
 */
export const slugify = (text) =>
  String(text)
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "event";

/**
 * @param {string} title the event title
 * @param {Date} [now] today (for tests)
 * @returns {string} e.g. "attendees-tech-meetup-2026-12-07.csv"
 */
export const csvFileName = (title, now = new Date()) => {
  const pad = (n) => String(n).padStart(2, "0");
  const day = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  return `attendees-${slugify(title)}-${day}.csv`;
};

/**
 * Starts the download of a text file in the browser.
 * @param {string} content the file content
 * @param {string} fileName the name proposed to the user
 * @param {string} [type] the MIME type (default CSV, UTF-8)
 */
export const downloadTextFile = (
  content,
  fileName,
  type = "text/csv;charset=utf-8",
) => {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  // the click has started the download: the object URL can go
  setTimeout(() => URL.revokeObjectURL(url), 0);
};

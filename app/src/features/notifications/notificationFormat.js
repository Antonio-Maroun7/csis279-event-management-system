/**
 * How each notification type looks: icon, label, toast colour, tone (CSS
 * class suffix). The keys are the NotificationKind values of the API.
 */
export const TYPE_STYLES = {
  CANCELLED: {
    icon: "✕",
    label: "Cancelled",
    toast: "warning",
    tone: "danger",
  },
  CHECKED_IN: {
    icon: "✓",
    label: "Checked in",
    toast: "success",
    tone: "success",
  },
  REGISTERED: {
    icon: "◉",
    label: "Registered",
    toast: "success",
    tone: "brand",
  },
  REMINDER: { icon: "◷", label: "Reminder", toast: "info", tone: "brand" },
  SOLD_OUT: { icon: "★", label: "Sold out", toast: "info", tone: "warning" },
  UPDATED: { icon: "↻", label: "Updated", toast: "info", tone: "warning" },
};

const RELATIVE_UNITS = [
  ["year", 365 * 24 * 60 * 60],
  ["month", 30 * 24 * 60 * 60],
  ["day", 24 * 60 * 60],
  ["hour", 60 * 60],
  ["minute", 60],
];

const relativeFormat = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

/**
 * "just now", "5 minutes ago", "yesterday", "3 days ago"...
 * @param {string|Date} value an ISO date
 * @param {number} [now] the current time in ms (for tests)
 * @returns {string} the time elapsed since value, or "" when value is empty
 */
export const formatRelativeTime = (value, now = Date.now()) => {
  if (!value) return "";
  const seconds = Math.round((new Date(value).getTime() - now) / 1000);

  for (const [unit, size] of RELATIVE_UNITS) {
    if (Math.abs(seconds) >= size) {
      return relativeFormat.format(Math.round(seconds / size), unit);
    }
  }
  return "just now";
};

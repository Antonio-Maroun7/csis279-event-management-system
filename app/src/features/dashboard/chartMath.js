/**
 * Small helpers of the dashboard charts (pure, unit-tested).
 */

/**
 * A "nice" top for the y axis: 1, 2, 5 or 10 × a power of ten, above the max.
 * @param {number} max the largest value
 * @returns {number} the axis maximum (at least 4, so a quiet month still has ticks)
 */
export const niceMax = (max) => {
  if (max <= 4) return 4;
  const power = 10 ** Math.floor(Math.log10(max));
  const step = [1, 2, 5, 10].find((n) => n * power >= max);
  return step * power;
};

/**
 * "2026-12-07" -> "7 Dec" (the day is a calendar date: no time zone shift).
 * @param {string} day YYYY-MM-DD
 * @returns {string}
 */
export const formatDay = (day) => {
  const [year, month, date] = day.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, date)));
};

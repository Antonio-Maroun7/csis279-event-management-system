/**
 * PostgreSQL returns NUMERIC columns (ticket_price) as strings to keep their
 * precision; the API sends numbers.
 *
 * @param value the column value from the database
 * @returns the value as a number (null/undefined are kept as they are)
 */
export const toFloat = (value: unknown): number | null | undefined =>
  value === null || value === undefined
    ? (value as null | undefined)
    : Number(value);

import { TransformFnParams } from 'class-transformer';

/**
 * Helpers for class-transformer's @Transform() in the DTOs.
 * They clean the input before class-validator checks it.
 */

/**
 * '' and null mean "not given", so @IsOptional() skips them.
 * @param params the value class-transformer received
 * @returns the value as a number, or undefined when it is empty
 */
export const toNumber = ({ value }: TransformFnParams): number | undefined =>
  value === '' || value === null || value === undefined
    ? undefined
    : Number(value);

/**
 * Rounds a price to cents, so 12.345 is stored as 12.35.
 * @param params the value class-transformer received
 * @returns the rounded number, or undefined when it is empty
 */
export const toCents = (params: TransformFnParams): number | undefined => {
  const number = toNumber(params);
  return number === undefined ? undefined : Math.round(number * 100) / 100;
};

/**
 * Removes the spaces around a text field ("  Sara " → "Sara").
 * @param params the value class-transformer received
 * @returns the trimmed text, or the value unchanged when it is not a string
 */
export const trim = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim() : value;

/**
 * Optional text: blank becomes null, so the column is cleared instead of holding ''.
 * @param params the value class-transformer received
 * @returns the trimmed text, or null when it is blank
 */
export const trimToNull = ({ value }: TransformFnParams): unknown => {
  if (typeof value !== 'string') return value;
  return value.trim() || null;
};

import { useCallback, useEffect, useState } from "react";

/**
 * How long the API asked to wait, read from its message:
 * "Too many failed sign-in attempts. Please try again in 12 minutes." → 12;
 * the per-address limit ("Please wait a minute...") → 1.
 * @param {string} message the TOO_MANY_REQUESTS message
 * @returns {number} minutes (at least 1)
 */
export const lockMinutes = (message = "") => {
  const match = /in (\d+) minutes?/.exec(message);
  return match ? Math.max(1, Number(match[1])) : 1;
};

/**
 * @param {string} email as typed
 * @returns {string} the email the API locks (trimmed, lower case)
 */
const normalize = (email = "") => email.trim().toLowerCase();

/**
 * What useLoginLock returns.
 * @typedef {Object} LoginLock
 * @property {(email: string) => boolean} isLocked true while this email is locked
 * @property {(error: Error, email: string) => void} noteError starts the lock when
 *   the error is TOO_MANY_REQUESTS
 */

/**
 * Remembers a sign-in lock (TOO_MANY_REQUESTS) for the email that got it, so
 * the form can disable its submit button until the time is over. Another
 * email is not locked here: the API decides (it locks per email).
 *
 *   const lock = useLoginLock();
 *   try { ... } catch (error) { lock.noteError(error, email); throw error; }
 *   <Button disabled={lock.isLocked(values.email)}>Sign in</Button>
 *
 * @returns {LoginLock} isLocked(email) and noteError(error, email)
 */
const useLoginLock = () => {
  const [lock, setLock] = useState(null); // { email, until }

  // unlock by itself when the time is over
  useEffect(() => {
    if (!lock) return undefined;
    const timer = setTimeout(
      () => setLock(null),
      Math.max(0, lock.until - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [lock]);

  /**
   * Starts the lock when the error is a TOO_MANY_REQUESTS.
   * @param {Error & { code?: string }} error what the API answered
   * @param {string} email the email of the attempt
   */
  const noteError = useCallback((error, email) => {
    if (error?.code === "TOO_MANY_REQUESTS") {
      setLock({
        email: normalize(email),
        until: Date.now() + lockMinutes(error.message) * 60_000,
      });
    }
  }, []);

  /**
   * @param {string} email the email in the form
   * @returns {boolean} true while this email is locked
   */
  const isLocked = useCallback(
    (email) => Boolean(lock) && normalize(email) === lock.email,
    [lock],
  );

  return {
    /** true while this email is locked: (email) => boolean */
    isLocked,
    /** starts the lock when the error is TOO_MANY_REQUESTS: (error, email) => void */
    noteError,
  };
};

export default useLoginLock;

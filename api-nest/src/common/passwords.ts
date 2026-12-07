import bcrypt from 'bcryptjs';

/** Same cost as the midterm API, so existing password hashes keep working. */
const SALT_ROUNDS = 10;

/**
 * @param password the plain password typed by the user
 * @returns the bcrypt hash to store in users.password_hash
 */
export const hashPassword = (password: string): Promise<string> =>
  bcrypt.hash(password, SALT_ROUNDS);

/**
 * A real hash of a random password, compared against when an email does not
 * exist: the answer then takes as long as for a wrong password, so the response
 * time doesn't tell which emails have an account.
 */
export const DUMMY_HASH = bcrypt.hashSync(
  'timing-equalizer-not-a-real-password',
  SALT_ROUNDS,
);

/**
 * @param password the plain password typed by the user
 * @param hash the bcrypt hash stored in users.password_hash
 * @returns true when the password matches the hash
 */
export const verifyPassword = (
  password: string,
  hash: string,
): Promise<boolean> => bcrypt.compare(password, hash);

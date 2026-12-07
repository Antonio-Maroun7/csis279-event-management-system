import { DatabaseError, ForeignKeyConstraintError } from 'sequelize';

/** SQLSTATE of a DELETE refused by a foreign key declared ON DELETE RESTRICT. */
export const RESTRICT_VIOLATION = '23001';

/**
 * True when the database refused a change because other rows still reference
 * the row (e.g. deleting a venue that events use).
 *
 * Every foreign key of the schema is ON DELETE RESTRICT: PostgreSQL then answers
 * with SQLSTATE 23001 (restrict_violation), which Sequelize reports as a plain
 * DatabaseError, not as a ForeignKeyConstraintError (that one is 23503, e.g.
 * inserting a row that points to a missing id). Both mean "still in use".
 *
 * @param error anything caught around a repository call
 * @returns true for a foreign key / restrict violation
 */
export const isStillReferenced = (error: unknown): boolean =>
  error instanceof ForeignKeyConstraintError ||
  (error instanceof DatabaseError &&
    (error.parent as { code?: string } | undefined)?.code ===
      RESTRICT_VIOLATION);

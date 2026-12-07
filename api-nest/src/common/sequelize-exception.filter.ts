import {
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import {
  BaseError,
  DatabaseError,
  ForeignKeyConstraintError,
  UniqueConstraintError,
  ValidationError,
} from 'sequelize';

const logger = new Logger('SequelizeExceptionFilter');

/**
 * PostgreSQL error codes that are the client's fault.
 * The rules live in the database (CHECK constraints, triggers), so their errors
 * are translated here into 400/409 with a readable message.
 */
const clientErrors: Record<string, [number, string]> = {
  '22P02': [HttpStatus.BAD_REQUEST, 'Invalid value'], // bad text for a number column
  '22003': [HttpStatus.BAD_REQUEST, 'Number is out of range'],
  '23514': [HttpStatus.BAD_REQUEST, 'A value breaks a database rule'], // CHECK constraint
  '23P01': [HttpStatus.CONFLICT, 'This conflicts with an existing record'], // EXCLUDE constraint
  // ON DELETE RESTRICT (every foreign key of the schema): Sequelize does not turn it into a ForeignKeyConstraintError
  '23001': [HttpStatus.CONFLICT, 'This record is still used by other records'],
};

/**
 * @param error a Sequelize error
 * @returns the PostgreSQL SQLSTATE code (e.g. "23514"), when there is one
 */
const pgCode = (error: BaseError): string | undefined =>
  error instanceof DatabaseError
    ? (error.parent as { code?: string }).code
    : undefined;

/** SQLSTATE of `RAISE EXCEPTION '...'` in our triggers and functions. */
const RAISED_BY_TRIGGER = 'P0001';

/**
 * Our own SQLSTATE codes (migration 010), raised with
 * `RAISE EXCEPTION USING ERRCODE = 'EM409'`, when a rule needs another answer than 400:
 * "Event not found" is a 404, "This event is sold out" is a 409, and the sign-in
 * lockout (EM429, migration 016) a 429 → TOO_MANY_REQUESTS.
 */
const RAISED_WITH_STATUS: Record<string, number> = {
  EM404: HttpStatus.NOT_FOUND,
  EM409: HttpStatus.CONFLICT,
  // the per-email sign-in lockout (migration 016): "Too many failed sign-in attempts..."
  EM429: HttpStatus.TOO_MANY_REQUESTS,
};

/**
 * @param error a Sequelize error
 * @returns the HTTP status and the message to send for it
 */
const toStatus = (error: BaseError): [number, string] => {
  if (error instanceof UniqueConstraintError)
    return [HttpStatus.CONFLICT, 'This value already exists'];
  if (error instanceof ForeignKeyConstraintError) {
    return [HttpStatus.CONFLICT, 'This record is still used by other records'];
  }
  if (error instanceof ValidationError)
    return [HttpStatus.BAD_REQUEST, error.message];
  const code = pgCode(error);
  // a business rule in a trigger said no ("This event is full"): its message is meant for the user
  if (code === RAISED_BY_TRIGGER)
    return [HttpStatus.BAD_REQUEST, (error as DatabaseError).parent.message];
  if (code && RAISED_WITH_STATUS[code])
    return [RAISED_WITH_STATUS[code], (error as DatabaseError).parent.message];
  if (code && clientErrors[code]) return clientErrors[code];
  // the full error holds the SQL and its values (password hashes...): log only what helps
  const parent = (error as DatabaseError).parent as
    { code?: string; message?: string } | undefined;
  logger.error(
    `${error.name}${parent?.code ? ` [${parent.code}]` : ''}: ${parent?.message ?? error.message}`,
  );
  return [HttpStatus.INTERNAL_SERVER_ERROR, 'Internal server error'];
};

/**
 * Fallback for database errors no service handled itself.
 * Services turn the errors they expect into specific messages ("A category with
 * this name already exists"); this filter makes sure any other database error is
 * a clean BAD_REQUEST/CONFLICT GraphQL error instead of a crash or a bare 500.
 */
@Catch(BaseError)
export class SequelizeExceptionFilter implements ExceptionFilter {
  /**
   * @param error the Sequelize error that was thrown
   * @returns an HttpException; Apollo puts it in the `errors` array of the reply
   *   and formatGraphqlError turns its status into `extensions.code`
   */
  catch(error: BaseError): HttpException {
    const [status, message] = toStatus(error);
    return new HttpException({ statusCode: status, message }, status);
  }
}

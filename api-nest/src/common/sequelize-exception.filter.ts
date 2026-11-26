import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { GqlContextType } from '@nestjs/graphql';
import { Response } from 'express';
import {
  BaseError,
  DatabaseError,
  ForeignKeyConstraintError,
  UniqueConstraintError,
  ValidationError,
} from 'sequelize';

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
  if (code && clientErrors[code]) return clientErrors[code];
  console.error(error);
  return [HttpStatus.INTERNAL_SERVER_ERROR, 'Internal server error'];
};

/**
 * Fallback for database errors no service handled itself.
 * Services turn the errors they expect into specific messages ("A category with
 * this name already exists"); this filter makes sure any other database error is
 * a clean 400/409 instead of a crash or a bare 500, for REST and GraphQL alike.
 */
@Catch(BaseError)
export class SequelizeExceptionFilter implements ExceptionFilter {
  /**
   * @param error the Sequelize error that was thrown
   * @param host gives access to the REST response or tells that this is GraphQL
   * @returns for GraphQL, an HttpException Apollo puts in the `errors` array; for REST, nothing (the response is sent)
   */
  catch(error: BaseError, host: ArgumentsHost): HttpException | void {
    const [status, message] = toStatus(error);

    // GraphQL has no response object to write to: returning the exception
    // lets Apollo put it in the "errors" array of the reply
    if (host.getType<GqlContextType>() === 'graphql') {
      return new HttpException({ statusCode: status, message }, status);
    }
    host
      .switchToHttp()
      .getResponse<Response>()
      .status(status)
      .json({ message });
  }
}

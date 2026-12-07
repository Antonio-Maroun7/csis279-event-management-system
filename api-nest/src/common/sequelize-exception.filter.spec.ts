import { HttpStatus } from '@nestjs/common';
import {
  BaseError,
  DatabaseError,
  ForeignKeyConstraintError,
  UniqueConstraintError,
} from 'sequelize';
import { formatGraphqlError } from './format-graphql-error.js';
import { SequelizeExceptionFilter } from './sequelize-exception.filter.js';

/**
 * A Sequelize DatabaseError as PostgreSQL raises it.
 * @param code the SQLSTATE
 * @param message the database's message
 * @returns the error
 */
const pgError = (code: string, message: string): DatabaseError =>
  new DatabaseError(
    Object.assign(new Error(message), { code, sql: 'SELECT 1' }),
  );

/**
 * Runs the filter, then the GraphQL formatting, like a real request.
 * @param error what the repository threw
 * @returns the status, the message and the extensions.code the client receives
 */
const answer = (error: BaseError) => {
  const exception = new SequelizeExceptionFilter().catch(error);
  const formatted = formatGraphqlError({
    message: exception.message,
    extensions: {
      code: 'X',
      originalError: { statusCode: exception.getStatus() },
    },
  });
  return {
    status: exception.getStatus(),
    message: (exception.getResponse() as { message: string }).message,
    code: formatted.extensions?.code,
  };
};

describe('SequelizeExceptionFilter (database errors → GraphQL codes)', () => {
  beforeEach(() => {
    // unknown errors are logged: keep the test output clean
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it("P0001 (a trigger's RAISE) → BAD_REQUEST with the trigger's message", () => {
    expect(
      answer(pgError('P0001', 'Start time must be in the future')),
    ).toEqual({
      status: HttpStatus.BAD_REQUEST,
      message: 'Start time must be in the future',
      code: 'BAD_REQUEST',
    });
  });

  it('EM404 → NOT_FOUND, EM409 → CONFLICT (our own SQLSTATEs)', () => {
    expect(
      answer(pgError('EM404', 'No ticket with this code for this event')),
    ).toMatchObject({
      code: 'NOT_FOUND',
      message: 'No ticket with this code for this event',
    });
    expect(answer(pgError('EM409', 'This event is sold out'))).toMatchObject({
      code: 'CONFLICT',
      message: 'This event is sold out',
    });
  });

  it('EM429 (per-email sign-in lockout) → TOO_MANY_REQUESTS with the minutes left', () => {
    expect(
      answer(
        pgError(
          'EM429',
          'Too many failed sign-in attempts. Please try again in 15 minutes.',
        ),
      ),
    ).toEqual({
      status: HttpStatus.TOO_MANY_REQUESTS,
      message:
        'Too many failed sign-in attempts. Please try again in 15 minutes.',
      code: 'TOO_MANY_REQUESTS',
    });
  });

  it('23001 (ON DELETE RESTRICT) and 23503 (foreign key) → CONFLICT "still used"', () => {
    expect(answer(pgError('23001', 'violates RESTRICT setting'))).toMatchObject(
      {
        code: 'CONFLICT',
        message: 'This record is still used by other records',
      },
    );
    expect(
      answer(
        new ForeignKeyConstraintError({
          parent: Object.assign(new Error('fk'), { code: '23503', sql: '' }),
        }),
      ),
    ).toMatchObject({
      code: 'CONFLICT',
      message: 'This record is still used by other records',
    });
  });

  it('23505 (unique) → CONFLICT, 23P01 (EXCLUDE) → CONFLICT', () => {
    expect(answer(new UniqueConstraintError({}))).toMatchObject({
      code: 'CONFLICT',
      message: 'This value already exists',
    });
    expect(answer(pgError('23P01', 'conflicting key value'))).toMatchObject({
      code: 'CONFLICT',
      message: 'This conflicts with an existing record',
    });
  });

  it('22P02 (bad text for a number) and 23514 (CHECK) → BAD_REQUEST', () => {
    expect(answer(pgError('22P02', 'invalid input syntax'))).toMatchObject({
      code: 'BAD_REQUEST',
      message: 'Invalid value',
    });
    expect(answer(pgError('23514', 'violates check constraint'))).toMatchObject(
      {
        code: 'BAD_REQUEST',
      },
    );
  });

  it('anything else → 500 "Internal server error", never the SQL or its values', () => {
    const result = answer(
      pgError('XX000', 'secret detail with a password hash'),
    );
    expect(result.status).toBe(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(result.message).toBe('Internal server error');
  });
});

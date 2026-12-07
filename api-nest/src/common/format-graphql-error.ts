import { GraphQLFormattedError } from 'graphql';

/** HTTP status → the `extensions.code` the React app switches on. */
const CODES: Record<number, string> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  429: 'TOO_MANY_REQUESTS',
  503: 'SERVICE_UNAVAILABLE',
};

/** What Nest puts in extensions.originalError when a resolver throws an HttpException. */
interface NestError {
  statusCode?: number;
  errors?: string[]; // from the ValidationPipe in setup.ts
}

/**
 * Turns Nest's HTTP errors into clean GraphQL errors: the real message,
 * a code the client can switch on, and never a stack trace.
 *
 * @param formatted the error Apollo is about to send
 * @returns the error the client receives, e.g.
 *   `{ message: "Event not found", extensions: { code: "NOT_FOUND" } }`
 */
export function formatGraphqlError(
  formatted: GraphQLFormattedError,
): GraphQLFormattedError {
  const original = formatted.extensions?.originalError as NestError | undefined;
  const { path, locations } = formatted;

  if (original?.errors) {
    return {
      message: original.errors.join(', '),
      path,
      locations,
      extensions: { code: 'BAD_REQUEST', errors: original.errors },
    };
  }
  if (original?.statusCode && CODES[original.statusCode]) {
    return {
      message: formatted.message,
      path,
      locations,
      extensions: { code: CODES[original.statusCode] },
    };
  }
  // anything unexpected: don't show the client what went wrong inside the server
  if (formatted.extensions?.code === 'INTERNAL_SERVER_ERROR') {
    return {
      message: 'Internal server error',
      path,
      locations,
      extensions: { code: 'INTERNAL_SERVER_ERROR' },
    };
  }
  // a query the schema refuses (unknown field, too deep, too many fields...):
  // the client sent something wrong, so it is a BAD_REQUEST like any bad input
  const code =
    formatted.extensions?.code === 'GRAPHQL_VALIDATION_FAILED' ||
    formatted.extensions?.code === 'GRAPHQL_PARSE_FAILED'
      ? 'BAD_REQUEST'
      : formatted.extensions?.code;
  return {
    message: formatted.message,
    path,
    locations,
    extensions: { code },
  };
}

/** What Nest passes to the GraphQL `context` function, for HTTP or WebSocket. */
interface ContextInput {
  /** HTTP: the Express request and response */
  req?: unknown;
  res?: unknown;
  /** WebSocket (graphql-ws): the payload of the client's connection_init message */
  connectionParams?: Record<string, unknown>;
  /** WebSocket (graphql-ws): the HTTP request that opened the socket */
  extra?: { request?: { headers?: Record<string, unknown> } };
}

/**
 * Builds the GraphQL context (`context` in app.module.ts).
 *
 * - HTTP queries and mutations: { req, res }, as before.
 * - WebSocket subscriptions have no Express request, so a small one is made
 *   with the token, and AuthGuard / PermissionsGuard work the same way.
 *   A browser can't set headers on a WebSocket, so the token is read from the
 *   connection params first ({"Authorization": "Bearer ..."}), then from the
 *   Authorization header of the opening request (Postman can send one).
 *
 * @param input what Nest received
 * @returns the context; guards and resolvers read `req` from it
 */
export function graphqlContext(input: ContextInput): {
  req: unknown;
  res?: unknown;
} {
  if (input.req) return { req: input.req, res: input.res };

  const params = input.connectionParams ?? {};
  const authorization =
    params.Authorization ??
    params.authorization ??
    input.extra?.request?.headers?.authorization;
  return {
    req: {
      headers: {
        authorization:
          typeof authorization === 'string' ? authorization : undefined,
      },
    },
  };
}

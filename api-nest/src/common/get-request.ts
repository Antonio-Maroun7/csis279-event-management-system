import { ExecutionContext } from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import { AuthenticatedRequest } from './authenticated-request.js';

/**
 * The API is GraphQL only: the HTTP request travels inside the GraphQL
 * context (see `context` in app.module.ts). Guards and decorators use this to find it.
 *
 * @param context the execution context Nest gives to a guard or decorator
 * @returns the HTTP request that carried the GraphQL operation
 */
export function getRequest(context: ExecutionContext): AuthenticatedRequest {
  return GqlExecutionContext.create(context).getContext().req;
}

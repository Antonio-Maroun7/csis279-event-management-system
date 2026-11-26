import { ExecutionContext } from '@nestjs/common';
import { GqlContextType, GqlExecutionContext } from '@nestjs/graphql';
import { AuthenticatedRequest } from './authenticated-request.js';

/**
 * REST and GraphQL keep the request in different places; guards and
 * decorators use this so they work for both.
 *
 * @param context the execution context Nest gives to a guard or decorator
 * @returns the HTTP request (REST: from the HTTP context, GraphQL: from the GraphQL context)
 */
export function getRequest(context: ExecutionContext): AuthenticatedRequest {
  if (context.getType<GqlContextType>() === 'graphql') {
    return GqlExecutionContext.create(context).getContext().req;
  }
  return context.switchToHttp().getRequest();
}

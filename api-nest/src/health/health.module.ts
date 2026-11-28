import { Module } from '@nestjs/common';
import { HealthResolver } from './graphql/health.resolver.js';
import { HealthService } from './health.service.js';

/**
 * Health feature: a GraphQL resolver and the service that does the work.
 * Every feature module of the project follows this same shape:
 * model, dto, repository, service, graphql/{type, resolver}.
 */
@Module({
  providers: [HealthService, HealthResolver],
})
export class HealthModule {}

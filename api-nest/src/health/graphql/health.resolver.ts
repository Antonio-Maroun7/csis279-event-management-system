import { Query, Resolver } from '@nestjs/graphql';
import { HealthService } from '../health.service.js';
import { HealthType } from './health.type.js';
import { Public } from '../../auth/public.decorator.js';

/**
 * GraphQL: `query { health { status database databaseTime uptimeSeconds } }`
 *
 * Code-first GraphQL needs at least one Query to build the schema; this is it.
 */
@Resolver(() => HealthType)
export class HealthResolver {
  /**
   * Creates the HealthResolver; Nest provides the dependencies.
   * @param healthService runs the actual check
   */
  constructor(private readonly healthService: HealthService) {}

  /**
   * @returns the health status
   * @throws SERVICE_UNAVAILABLE when the database does not answer
   */
  @Public()
  @Query(() => HealthType, {
    description: 'Tells whether the API and the database are running',
  })
  health(): Promise<HealthType> {
    return this.healthService.check();
  }
}

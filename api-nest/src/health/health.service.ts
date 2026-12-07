import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { HealthType } from './graphql/health.type.js';

/**
 * Checks that PostgreSQL answers. Used by the GraphQL resolver.
 */
@Injectable()
export class HealthService {
  /**
   * Creates the HealthService; Nest provides the dependencies.
   * @param sequelize the database connection created by DatabaseModule
   */
  constructor(private readonly sequelize: Sequelize) {}

  /**
   * Runs `SELECT NOW()` on the database.
   *
   * @returns status "ok", database "connected", the database time and the API uptime
   * @throws ServiceUnavailableException (503) when the database does not answer
   */
  async check(): Promise<HealthType> {
    try {
      const [row] = await this.sequelize.query<{ now: Date }>(
        'SELECT NOW() AS now',
        {
          type: QueryTypes.SELECT,
        },
      );
      return {
        status: 'ok',
        database: 'connected',
        databaseTime: row.now,
        uptimeSeconds: Math.round(process.uptime() * 10) / 10,
      };
    } catch {
      throw new ServiceUnavailableException('Database is not reachable');
    }
  }
}

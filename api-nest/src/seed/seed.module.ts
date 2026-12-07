import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { validateEnv } from '../common/validate-env.js';
import { DatabaseModule } from '../database/database.module.js';
import { SeedService } from './seed.service.js';

/**
 * Everything `npm run seed` needs, and nothing more: the configuration of
 * api-nest/.env and the database connection (no GraphQL, no HTTP server, no
 * scheduler). Bootstrapped by main-seed.ts with createApplicationContext.
 */
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    DatabaseModule,
  ],
  providers: [SeedService],
})
export class SeedModule {}

import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { GraphQLModule } from '@nestjs/graphql';
import { join } from 'node:path';
import { AuthGuard } from './auth/auth.guard.js';
import { AuthModule } from './auth/auth.module.js';
import { formatGraphqlError } from './common/format-graphql-error.js';
import { queryLimitsRule } from './common/query-limits.js';
import { SequelizeExceptionFilter } from './common/sequelize-exception.filter.js';
import { validateEnv } from './common/validate-env.js';
import { DatabaseModule } from './database/database.module.js';
import { HealthModule } from './health/health.module.js';
import { PermissionsGuard } from './permissions/permissions.guard.js';
import { PermissionsModule } from './permissions/permissions.module.js';
import { RolesModule } from './roles/roles.module.js';
import { UsersModule } from './users/users.module.js';
import { ThrottlerModule } from '@nestjs/throttler';
import { TwoFactorModule } from './two-factor/two-factor.module.js';
import { ProfileModule } from './profile/profile.module.js';
import { CategoriesModule } from './categories/categories.module.js';
import { VenuesModule } from './venues/venues.module.js';
import { EventsModule } from './events/events.module.js';
import { ScheduleModule } from '@nestjs/schedule';
import { RegistrationsModule } from './registrations/registrations.module.js';
import { graphqlContext } from './common/graphql-context.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { FaceRecognitionModule } from './face-recognition/face-recognition.module.js';
import { DashboardModule } from './dashboard/dashboard.module.js';

/**
 * Root module: wires configuration, the database, GraphQL and every feature module.
 * Each feature (health, auth, users, categories, venues, events, ...) is its own
 * module and is added to `imports` when it is built.
 */
@Module({
  imports: [
    // reads api-nest/.env once, checks it, and makes ConfigService available everywhere
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    DatabaseModule,
    // background jobs (@Cron), e.g. marking ended events as completed
    ScheduleModule.forRoot(),
    // rate limiting, counted per IP address. Only the operations marked
    // @UseGuards(GqlThrottlerGuard) are limited (login, register, 2FA code)
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 10 }]),
    GraphQLModule.forRoot<ApolloDriverConfig>({
      driver: ApolloDriver,
      // code first: the schema is generated from the @ObjectType/@InputType classes
      autoSchemaFile: join(process.cwd(), 'src/schema.gql'),
      sortSchema: true,
      // served at /api/graphql (global prefix from setup.ts)
      useGlobalPrefix: true,
      // the GraphiQL page opened in the browser at /api/graphql. Its requests must
      // also go to /api/graphql: by default it sends them to /graphql (no prefix).
      // An explicit option overrides Apollo's "off in production", so check it here
      graphiql:
        process.env.NODE_ENV === 'production'
          ? false
          : { url: '/api/graphql' },
      // subscriptions (live notifications) over WebSocket at the same address:
      // ws://localhost:<PORT>/api/graphql, protocol graphql-ws.
      // The path is written WITHOUT /api: useGlobalPrefix also prefixes the
      // graphql-ws path, so '/api/graphql' would end up at /api/api/graphql
      subscriptions: { 'graphql-ws': { path: '/graphql' } },
      // the request and response go into the GraphQL context: the guards read
      // the token from req, the rate limiter also sets headers on res.
      // For a WebSocket, graphqlContext makes a request holding the token
      context: graphqlContext,
      // also run the guards on @ResolveField methods
      fieldResolverEnhancers: ['guards'],
      // refuse queries nested deeper than 8 levels or selecting more than 300 fields
      // before they run (code BAD_REQUEST), see common/query-limits.ts
      validationRules: [queryLimitsRule()],
      formatError: formatGraphqlError,
    }),
    HealthModule,
    AuthModule,
    PermissionsModule,
    RolesModule,
    UsersModule,
    TwoFactorModule,
    ProfileModule,
    CategoriesModule,
    VenuesModule,
    EventsModule,
    RegistrationsModule,
    NotificationsModule,
    FaceRecognitionModule,
    DashboardModule,
  ],
  providers: [
    // global guards, in this order: who are you (UNAUTHENTICATED), then are you allowed (FORBIDDEN)
    { provide: APP_GUARD, useExisting: AuthGuard },
    { provide: APP_GUARD, useExisting: PermissionsGuard },
    // a database error never reaches the client as a bare 500
    { provide: APP_FILTER, useClass: SequelizeExceptionFilter },
  ],
})
export class AppModule {}

import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { GraphQLModule } from '@nestjs/graphql';
import { join } from 'node:path';
import { AuthGuard } from './auth/auth.guard.js';
import { AuthModule } from './auth/auth.module.js';
import { formatGraphqlError } from './common/format-graphql-error.js';
import { SequelizeExceptionFilter } from './common/sequelize-exception.filter.js';
import { validateEnv } from './common/validate-env.js';
import { DatabaseModule } from './database/database.module.js';
import { HealthModule } from './health/health.module.js';
import { PermissionsGuard } from './permissions/permissions.guard.js';
import { PermissionsModule } from './permissions/permissions.module.js';
import { RolesModule } from './roles/roles.module.js';
import { UsersModule } from './users/users.module.js';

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
    GraphQLModule.forRoot<ApolloDriverConfig>({
      driver: ApolloDriver,
      // code first: the schema is generated from the @ObjectType/@InputType classes
      autoSchemaFile: join(process.cwd(), 'src/schema.gql'),
      sortSchema: true,
      // served at /api/graphql (global prefix from setup.ts)
      useGlobalPrefix: true,
      // the GraphiQL page opened in the browser at /api/graphql. Its requests must
      // also go to /api/graphql: by default it sends them to /graphql (no prefix)
      graphiql: { url: '/api/graphql' },
      // the request goes into the GraphQL context so the guards can read its token
      context: ({ req }: { req: unknown }) => ({ req }),
      // also run the guards on @ResolveField methods
      fieldResolverEnhancers: ['guards'],
      formatError: formatGraphqlError,
    }),
    HealthModule,
    AuthModule,
    PermissionsModule,
    RolesModule,
    UsersModule,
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

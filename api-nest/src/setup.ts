import {
  BadRequestException,
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/**
 * Applies the settings every copy of the app needs: the real server (main.ts)
 * and the e2e tests use it, so tests run the app exactly as it is served.
 *
 * - the GraphQL endpoint is /api/graphql (global prefix api)
 * - CORS only for the React app (CLIENT_URL)
 * - a global ValidationPipe that checks every input of every resolver; a failure
 *   becomes a GraphQL error with code BAD_REQUEST and one message per field
 *   (e.g. "Email is required"), see format-graphql-error.ts
 *
 * @param app the Nest application created by NestFactory or by Test.createTestingModule
 * @returns the same application, so calls can be chained
 */
export function configureApp(app: INestApplication): INestApplication {
  const config = app.get(ConfigService);

  app.setGlobalPrefix('api');
  app.enableCors({
    origin: config.get<string>('CLIENT_URL') ?? 'http://localhost:5173',
  });
  app.enableShutdownHooks();
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // drops fields the DTO does not declare
      transform: true, // turns the GraphQL arguments into DTO instances
      // checks every @InputType/@ArgsType of the resolvers.
      // one message per field: "Email is required", not also "Invalid email".
      // decorators run bottom-up, so the last failed rule is the top-most one in the DTO
      exceptionFactory: (errors) =>
        new BadRequestException({
          errors: errors
            .map((error) => Object.values(error.constraints ?? {}).at(-1))
            .filter(Boolean),
        }),
    }),
  );
  return app;
}

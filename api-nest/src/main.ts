import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configureApp } from './setup.js';

/**
 * Starts the EventFlow API.
 *
 * Builds the Nest application, applies the shared configuration (prefix, CORS,
 * validation) and listens on PORT (default 3000, the port the frontend expects).
 *
 * @returns a promise that resolves once the server is listening
 */
async function bootstrap(): Promise<void> {
  const app = configureApp(await NestFactory.create(AppModule));
  await app.listen(process.env.PORT ?? 3000);
  const url = await app.getUrl();
  console.log(`GraphQL: ${url}/api/graphql`);
}
await bootstrap();

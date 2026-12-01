import {
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import { ThrottlerGuard } from '@nestjs/throttler';

/**
 * Limit for the operations that check a password or a 2FA code:
 * 5 attempts per minute from the same IP address, so passwords and
 * 6-digit codes can't be guessed by trying thousands of them.
 */
export const LOGIN_THROTTLE = { default: { limit: 5, ttl: 60_000 } };

/**
 * ThrottlerGuard reads the request from the HTTP context; with GraphQL the
 * request and response are inside the GraphQL context (see `context` in app.module.ts).
 * Use it with @UseGuards(GqlThrottlerGuard) and @Throttle(LOGIN_THROTTLE).
 */
@Injectable()
export class GqlThrottlerGuard extends ThrottlerGuard {
  /**
   * @param context the GraphQL operation being executed
   * @returns the HTTP request (to read the IP address) and response (to set the rate-limit headers)
   */
  protected override getRequestResponse(context: ExecutionContext) {
    const { req, res } = GqlExecutionContext.create(context).getContext();
    return { req, res };
  }

  /**
   * Called when the limit is reached.
   * @throws HttpException 429, which format-graphql-error.ts turns into code TOO_MANY_REQUESTS
   */
  protected override async throwThrottlingException(): Promise<void> {
    throw new HttpException(
      {
        statusCode: HttpStatus.TOO_MANY_REQUESTS,
        message: 'Too many attempts. Please wait a minute and try again',
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}

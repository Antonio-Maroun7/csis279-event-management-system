import { SetMetadata } from '@nestjs/common';

/** Metadata key read by AuthGuard. */
export const IS_PUBLIC_KEY = 'isPublic';

/**
 * Every query and mutation needs a token, unless it is marked @Public()
 * (register, login, health).
 * @returns the decorator
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

import { SetMetadata } from '@nestjs/common';

/** Metadata key read by PermissionsGuard. */
export const PERMISSIONS_KEY = 'permissions';

/**
 * Marks a query or mutation as needing permissions; the user needs every code listed.
 * Example: `@RequirePermissions('users:delete')`
 *
 * @param codes permission codes, "<resource>:<action>"
 * @returns the decorator
 */
export const RequirePermissions = (...codes: string[]) =>
  SetMetadata(PERMISSIONS_KEY, codes);

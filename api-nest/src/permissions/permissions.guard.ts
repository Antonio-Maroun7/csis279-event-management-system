import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { getRequest } from '../common/get-request.js';
import { PermissionsRepository } from './permissions.repository.js';
import { PERMISSIONS_KEY } from './require-permissions.decorator.js';

/**
 * Global guard that runs after AuthGuard.
 * Permissions are read from the database (not from the token), so a removed
 * permission stops working right away instead of when the token expires.
 * UNAUTHENTICATED = we don't know who you are, FORBIDDEN = we know, but you're not allowed.
 */
@Injectable()
export class PermissionsGuard implements CanActivate {
  /**
   * Creates the PermissionsGuard; Nest provides the dependencies.
   * @param reflector reads the @RequirePermissions() metadata
   * @param permissionsRepository loads the user's permission codes
   */
  constructor(
    private readonly reflector: Reflector,
    private readonly permissionsRepository: PermissionsRepository,
  ) {}

  /**
   * @param context the query or mutation being executed
   * @returns true when no permission is required, or the user has every required one
   * @throws ForbiddenException when a required permission is missing
   */
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<string[] | undefined>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!required?.length) return true;

    const request = getRequest(context);
    request.permissions ??= new Set(
      await this.permissionsRepository.findCodesByUserId(request.userId),
    );

    if (!required.every((code) => request.permissions!.has(code))) {
      throw new ForbiddenException("You don't have permission to do this");
    }
    return true;
  }
}

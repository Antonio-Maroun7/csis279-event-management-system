import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { UniqueConstraintError } from 'sequelize';
import { isStillReferenced } from '../common/foreign-key.js';
import { PermissionsRepository } from '../permissions/permissions.repository.js';
import { RoleDto } from './dto/role.dto.js';
import { RoleRecord, RolesRepository } from './roles.repository.js';

/**
 * @param error what the repository threw
 * @returns a clear CONFLICT error for a duplicate name, otherwise the error unchanged
 */
const toConflict = (error: unknown) =>
  error instanceof UniqueConstraintError
    ? new ConflictException('A role with this name already exists')
    : error;

/**
 * Business rules for roles.
 */
@Injectable()
export class RolesService {
  /**
   * Creates the RolesService; Nest provides the dependencies.
   * @param rolesRepository the RolesRepository (injected by Nest)
   * @param permissionsRepository the PermissionsRepository (injected by Nest)
   */
  constructor(
    private readonly rolesRepository: RolesRepository,
    private readonly permissionsRepository: PermissionsRepository,
  ) {}

  /**
   * @returns every role
   */
  findAll(): Promise<RoleRecord[]> {
    return this.rolesRepository.findAll();
  }

  /**
   * @param id the role id
   * @returns the role
   * @throws NotFoundException when it doesn't exist
   */
  async findOne(id: number): Promise<RoleRecord> {
    const role = await this.rolesRepository.findById(id);
    if (!role) throw new NotFoundException('Role not found');
    return role;
  }

  /**
   * @param role the validated input
   * @returns the new role
   * @throws BadRequestException for unknown permission codes
   * @throws ConflictException when the name is taken
   */
  async create(role: RoleDto): Promise<RoleRecord> {
    await this.checkPermissionCodes(role.permissions);
    try {
      return await this.rolesRepository.create(role);
    } catch (error) {
      throw toConflict(error);
    }
  }

  /**
   * @param id the role id
   * @param role the validated input
   * @returns the updated role
   * @throws NotFoundException / ConflictException (built-in role or name taken) / BadRequestException
   */
  async update(id: number, role: RoleDto): Promise<RoleRecord> {
    await this.getEditableRole(id);
    await this.checkPermissionCodes(role.permissions);

    let updated: RoleRecord | undefined;
    try {
      updated = await this.rolesRepository.update(id, role);
    } catch (error) {
      throw toConflict(error);
    }
    if (!updated) throw new NotFoundException('Role not found');
    return updated;
  }

  /**
   * @param id the role id
   * @throws NotFoundException / ConflictException (built-in role, or still assigned to users)
   */
  async remove(id: number): Promise<void> {
    await this.getEditableRole(id);

    let deleted: boolean;
    try {
      deleted = await this.rolesRepository.remove(id);
    } catch (error) {
      // user_roles.role_id is ON DELETE RESTRICT
      if (isStillReferenced(error)) {
        throw new ConflictException(
          'Role is assigned to users and cannot be deleted',
        );
      }
      throw error;
    }
    if (!deleted) throw new NotFoundException('Role not found');
  }

  /**
   * Permissions are defined by the code, so a role can only use codes that exist.
   * @throws BadRequestException listing the unknown codes
   */
  private async checkPermissionCodes(codes: string[]): Promise<void> {
    const known = new Set(
      (await this.permissionsRepository.findAll()).map(
        (permission) => permission.code,
      ),
    );
    const unknown = codes.filter((code) => !known.has(code));
    if (unknown.length > 0) {
      throw new BadRequestException(
        `Unknown permissions: ${unknown.join(', ')}`,
      );
    }
  }

  /**
   * The built-in admin role is protected (the trigger trg_roles_protect_system also
   * refuses it); checking here first gives a clear CONFLICT error.
   * @throws NotFoundException / ConflictException
   */
  private async getEditableRole(id: number): Promise<RoleRecord> {
    const role = await this.findOne(id);
    if (role.isSystem) {
      throw new ConflictException(
        `The ${role.name} role is built in and can't be changed`,
      );
    }
    return role;
  }
}

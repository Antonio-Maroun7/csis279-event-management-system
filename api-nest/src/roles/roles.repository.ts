import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op, Transaction, literal } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { Permission } from '../permissions/permission.model.js';
import { RoleDto } from './dto/role.dto.js';
import { RolePermission } from './role-permission.model.js';
import { Role } from './role.model.js';

/** A role as the API returns it. */
export interface RoleRecord {
  id: number;
  name: string;
  description: string | null;
  isSystem: boolean;
  isDefault: boolean;
  userCount: number;
  permissions: string[];
}

// each role comes with its permission codes and how many users have it
const withPermissions = {
  attributes: [
    'id',
    'name',
    'description',
    'isSystem',
    'isDefault',
    [
      literal(
        '(SELECT count(*)::int FROM user_roles WHERE user_roles.role_id = "Role"."id")',
      ),
      'userCount',
    ],
  ] as never,
  include: [
    { model: Permission, attributes: ['code'], through: { attributes: [] } },
  ],
  order: [
    ['id', 'ASC'],
    [{ model: Permission, as: 'permissions' }, 'code', 'ASC'],
  ] as never,
};

/**
 * @param role a role loaded with withPermissions
 * @returns the role with its permissions as a list of codes
 */
const toRecord = (role: Role): RoleRecord => {
  const { permissions, ...rest } = role.get({ plain: true });
  return {
    ...rest,
    permissions: (permissions as Permission[]).map(
      (permission) => permission.code,
    ),
  };
};

/**
 * Database access for roles and their permissions.
 */
@Injectable()
export class RolesRepository {
  /**
   * Creates the RolesRepository; Nest provides the dependencies.
   * @param roleModel the typeof Role (injected by Nest)
   * @param permissionModel the typeof Permission (injected by Nest)
   * @param rolePermissionModel the typeof RolePermission (injected by Nest)
   * @param sequelize the Sequelize (injected by Nest)
   */
  constructor(
    @InjectModel(Role) private readonly roleModel: typeof Role,
    @InjectModel(Permission)
    private readonly permissionModel: typeof Permission,
    @InjectModel(RolePermission)
    private readonly rolePermissionModel: typeof RolePermission,
    private readonly sequelize: Sequelize,
  ) {}

  /**
   * @returns every role with its permission codes and user count
   */
  async findAll(): Promise<RoleRecord[]> {
    const roles = await this.roleModel.findAll(withPermissions);
    return roles.map(toRecord);
  }

  /**
   * @param id the role id
   * @param transaction when called inside a transaction
   * @returns the role, or undefined when it doesn't exist
   */
  async findById(
    id: number,
    transaction?: Transaction,
  ): Promise<RoleRecord | undefined> {
    const role = await this.roleModel.findOne({
      where: { id },
      ...withPermissions,
      transaction,
    });
    return role ? toRecord(role) : undefined;
  }

  /**
   * Creates the role and its permissions in one transaction.
   * @param role the validated input
   * @returns the new role
   * @throws UniqueConstraintError when the name is taken
   */
  async create(role: RoleDto): Promise<RoleRecord> {
    return this.sequelize.transaction(async (transaction) => {
      if (role.isDefault) await this.clearDefault(transaction);
      const created = await this.roleModel.create(
        {
          name: role.name,
          description: role.description ?? null,
          isDefault: role.isDefault ?? false,
        },
        { transaction },
      );
      await this.setPermissions(created.id, role.permissions, transaction);
      return (await this.findById(created.id, transaction))!;
    });
  }

  /**
   * Updates the role and replaces its permissions in one transaction.
   * @param id the role id
   * @param role the validated input
   * @returns the updated role, or undefined when it doesn't exist
   * @throws UniqueConstraintError when the name is taken
   */
  async update(id: number, role: RoleDto): Promise<RoleRecord | undefined> {
    return this.sequelize.transaction(async (transaction) => {
      // only one role can be the default (index uq_roles_single_default), so clear it first
      if (role.isDefault) await this.clearDefault(transaction, id);

      const [count] = await this.roleModel.update(
        {
          name: role.name,
          description: role.description ?? null,
          isDefault: role.isDefault ?? false,
        },
        { where: { id }, transaction },
      );
      if (!count) return undefined;

      await this.setPermissions(id, role.permissions, transaction);
      return this.findById(id, transaction);
    });
  }

  /**
   * @param id the role id
   * @returns true when a row was deleted
   * @throws DatabaseError 23001 when the role is still assigned to users (see isStillReferenced)
   */
  async remove(id: number): Promise<boolean> {
    return (await this.roleModel.destroy({ where: { id } })) > 0;
  }

  /**
   * Removes the default flag from the current default role (except `exceptId`).
   */
  private async clearDefault(
    transaction: Transaction,
    exceptId?: number,
  ): Promise<void> {
    await this.roleModel.update(
      { isDefault: false },
      {
        where: {
          isDefault: true,
          ...(exceptId ? { id: { [Op.ne]: exceptId } } : {}),
        },
        transaction,
      },
    );
  }

  /**
   * Replaces the role's permissions with the given codes.
   */
  private async setPermissions(
    roleId: number,
    codes: string[],
    transaction: Transaction,
  ): Promise<void> {
    await this.rolePermissionModel.destroy({ where: { roleId }, transaction });
    const permissions = await this.permissionModel.findAll({
      where: { code: { [Op.in]: codes } },
      attributes: ['id'],
      transaction,
    });
    await this.rolePermissionModel.bulkCreate(
      permissions.map((permission) => ({
        roleId,
        permissionId: permission.id,
      })),
      { transaction },
    );
  }
}

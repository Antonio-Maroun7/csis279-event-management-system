import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { Permission } from './permission.model.js';

/** A permission as the API returns it. */
export interface PermissionRecord {
  id: number;
  code: string;
  description: string | null;
}

/**
 * Database access for permissions.
 */
@Injectable()
export class PermissionsRepository {
  /**
   * Creates the PermissionsRepository; Nest provides the dependencies.
   * @param permissionModel the Sequelize model of `permissions`
   * @param sequelize the connection, to call the SQL function user_permission_codes()
   */
  constructor(
    @InjectModel(Permission)
    private readonly permissionModel: typeof Permission,
    private readonly sequelize: Sequelize,
  ) {}

  /**
   * @returns every permission, sorted by code
   */
  async findAll(): Promise<PermissionRecord[]> {
    const permissions = await this.permissionModel.findAll({
      attributes: ['id', 'code', 'description'],
      order: [['code', 'ASC']],
    });
    return permissions.map((permission) => permission.get({ plain: true }));
  }

  /**
   * Every permission the user gets from any of their roles. The work is done by
   * the database function user_permission_codes() (migration 004).
   *
   * @param userId the logged-in user
   * @returns the permission codes, sorted, e.g. ["roles:read", "users:read"]
   */
  async findCodesByUserId(userId: number): Promise<string[]> {
    const rows = await this.sequelize.query<{ code: string }>(
      'SELECT code FROM public.user_permission_codes(:userId) AS code',
      { replacements: { userId }, type: QueryTypes.SELECT },
    );
    return rows.map((row) => row.code);
  }
}

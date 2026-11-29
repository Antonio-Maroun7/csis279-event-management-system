import {
  BelongsToMany,
  Column,
  DataType,
  Model,
  Table,
} from 'sequelize-typescript';
import { Permission } from '../permissions/permission.model.js';
import { RolePermission } from './role-permission.model.js';

/**
 * Sequelize model of the `roles` table (migration 004).
 */
@Table({ tableName: 'roles', timestamps: false })
export class Role extends Model {
  @Column({ type: DataType.INTEGER, primaryKey: true, autoIncrement: true })
  id: number;

  // unique ignoring case (index uq_roles_name_lower)
  @Column({ type: DataType.STRING(50), allowNull: false })
  name: string;

  @Column({ type: DataType.TEXT })
  description: string | null;

  // built-in roles (admin) can't be edited or deleted (trigger trg_roles_protect_system)
  @Column({
    type: DataType.BOOLEAN,
    allowNull: false,
    defaultValue: false,
    field: 'is_system',
  })
  isSystem: boolean;

  // the role given to new accounts; at most one role has it (index uq_roles_single_default)
  @Column({
    type: DataType.BOOLEAN,
    allowNull: false,
    defaultValue: false,
    field: 'is_default',
  })
  isDefault: boolean;

  @Column({ type: DataType.DATE, field: 'created_at' })
  createdAt: Date;

  @BelongsToMany(() => Permission, () => RolePermission)
  permissions: Permission[];
}

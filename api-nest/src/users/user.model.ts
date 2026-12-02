import {
  BelongsToMany,
  Column,
  DataType,
  DefaultScope,
  Model,
  Scopes,
  Table,
} from 'sequelize-typescript';
import { Role } from '../roles/role.model.js';
import { UserRole } from '../roles/user-role.model.js';

/**
 * Sequelize model of the `users` table.
 *
 * The password hash and the 2FA secret are left out of every query unless the
 * `withSecrets` scope is used on purpose (login and 2FA only).
 * The old `role` column is not mapped: roles now live in user_roles (migration 004).
 */
@DefaultScope(() => ({
  attributes: {
    exclude: ['passwordHash', 'twoFactorSecret', 'passwordChangedAt'],
  },
}))
@Scopes(() => ({
  withSecrets: {
    attributes: {
      include: ['passwordHash', 'twoFactorSecret'],
    },
  },
}))
@Table({ tableName: 'users', timestamps: false })
export class User extends Model {
  @Column({ type: DataType.INTEGER, primaryKey: true, autoIncrement: true })
  id: number;

  @Column({ type: DataType.STRING(60), allowNull: false, field: 'first_name' })
  firstName: string;

  @Column({ type: DataType.STRING(60), allowNull: false, field: 'last_name' })
  lastName: string;

  // unique ignoring case (index uq_users_email_lower, migration 003)
  @Column({ type: DataType.STRING(255), allowNull: false })
  email: string;

  @Column({
    type: DataType.STRING(255),
    allowNull: false,
    field: 'password_hash',
  })
  passwordHash: string;

  // encrypted TOTP secret (used in step 4)
  @Column({ type: DataType.TEXT, field: 'two_factor_secret' })
  twoFactorSecret: string | null;

  @Column({ type: DataType.BOOLEAN, field: 'two_factor_enabled' })
  twoFactorEnabled: boolean;

  @Column({ type: DataType.DATE, field: 'created_at' })
  createdAt: Date;

  // set by the trigger trg_users_updated_at (migration 003)
  @Column({ type: DataType.DATE, field: 'updated_at' })
  updatedAt: Date;

  // set by the trigger trg_users_password_changed_at (migration 006);
  // tokens created before it are refused by AuthGuard
  @Column({ type: DataType.DATE, field: 'password_changed_at' })
  passwordChangedAt: Date;

  @BelongsToMany(() => Role, () => UserRole)
  roles: Role[];
}

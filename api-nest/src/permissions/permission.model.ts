import { Column, DataType, Model, Table } from 'sequelize-typescript';

/**
 * Sequelize model of the `permissions` table (migration 004).
 * Codes are "<resource>:<action>" and are checked by @RequirePermissions();
 * new ones are added by the migration of the feature that uses them.
 */
@Table({ tableName: 'permissions', timestamps: false })
export class Permission extends Model {
  @Column({ type: DataType.INTEGER, primaryKey: true, autoIncrement: true })
  id: number;

  @Column({ type: DataType.STRING(60), allowNull: false, unique: true })
  code: string;

  @Column({ type: DataType.TEXT })
  description: string | null;
}

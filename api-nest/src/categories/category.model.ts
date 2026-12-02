import { Column, DataType, Model, Table } from 'sequelize-typescript';

/**
 * Sequelize model of the `categories` table (migrations 003 and 007).
 */
@Table({ tableName: 'categories', timestamps: false })
export class Category extends Model {
  @Column({ type: DataType.INTEGER, primaryKey: true, autoIncrement: true })
  id: number;

  // cleaned by the trigger trg_categories_normalize_name and unique ignoring case
  @Column({ type: DataType.STRING(100), allowNull: false })
  name: string;

  @Column({ type: DataType.TEXT })
  description: string | null;

  // hidden categories can't be chosen for new events
  @Column({
    type: DataType.BOOLEAN,
    allowNull: false,
    defaultValue: true,
    field: 'is_active',
  })
  isActive: boolean;

  @Column({ type: DataType.DATE, field: 'created_at' })
  createdAt: Date;

  // set by the trigger trg_categories_updated_at (migration 003)
  @Column({ type: DataType.DATE, field: 'updated_at' })
  updatedAt: Date;
}

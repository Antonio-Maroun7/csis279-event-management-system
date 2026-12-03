import { Column, DataType, Model, Table } from 'sequelize-typescript';

/**
 * Sequelize model of the `venues` table (migrations 002, 003 and 008).
 */
@Table({ tableName: 'venues', timestamps: false })
export class Venue extends Model {
  @Column({ type: DataType.INTEGER, primaryKey: true, autoIncrement: true })
  id: number;

  // name + city are unique ignoring case (uq_venues_name_city); the text is cleaned by a trigger
  @Column({ type: DataType.STRING(120), allowNull: false })
  name: string;

  @Column({ type: DataType.STRING(255), allowNull: false })
  address: string;

  @Column({ type: DataType.STRING(100), allowNull: false })
  city: string;

  // 1..100000, and never below a planned event's capacity (trigger)
  @Column({ type: DataType.INTEGER, allowNull: false, field: 'max_capacity' })
  maxCapacity: number;

  @Column({ type: DataType.DATE, field: 'created_at' })
  createdAt: Date;

  // set by the trigger trg_venues_updated_at (migration 003)
  @Column({ type: DataType.DATE, field: 'updated_at' })
  updatedAt: Date;
}

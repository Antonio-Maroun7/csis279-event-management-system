import { Column, DataType, Model, Table } from 'sequelize-typescript';
import { EventStatus } from './event-status.enum.js';

/**
 * Sequelize model of the `events` table. Its rules are in the database
 * (migration 009): no double booking, capacity <= venue, status moves...
 */
@Table({ tableName: 'events', timestamps: false })
export class Event extends Model {
  @Column({ type: DataType.INTEGER, primaryKey: true, autoIncrement: true })
  id: number;

  @Column({ type: DataType.INTEGER, allowNull: false, field: 'organizer_id' })
  organizerId: number;

  @Column({ type: DataType.INTEGER, allowNull: false, field: 'venue_id' })
  venueId: number;

  @Column({ type: DataType.INTEGER, allowNull: false, field: 'category_id' })
  categoryId: number;

  @Column({ type: DataType.STRING(120), allowNull: false })
  title: string;

  @Column({ type: DataType.TEXT })
  description: string | null;

  @Column({ type: DataType.DATE, allowNull: false, field: 'start_time' })
  startTime: Date;

  @Column({ type: DataType.DATE, allowNull: false, field: 'end_time' })
  endTime: Date;

  @Column({ type: DataType.INTEGER, allowNull: false })
  capacity: number;

  // NUMERIC(10,2): PostgreSQL returns it as a string, see toRecord in the repository
  @Column({ type: DataType.DECIMAL(10, 2), allowNull: false })
  price: string;

  @Column({ type: DataType.STRING(20), allowNull: false })
  status: EventStatus;

  @Column({ type: DataType.DATE, field: 'created_at' })
  createdAt: Date;

  // set by the trigger trg_events_updated_at (migration 003)
  @Column({ type: DataType.DATE, field: 'updated_at' })
  updatedAt: Date;
}

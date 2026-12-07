import { Column, DataType, Model, Table } from 'sequelize-typescript';
import { RegistrationStatus } from './registration-status.enum.js';

/**
 * Sequelize model of the `registrations` table. Its rules are in the database
 * (migration 010): published event, not started, not already registered,
 * a seat left (event row locked), a ticket created by a trigger.
 *
 * status, registered_at and cancelled_at are never sent by the API:
 * the database's default and triggers set them.
 */
@Table({ tableName: 'registrations', timestamps: false })
export class Registration extends Model {
  @Column({ type: DataType.INTEGER, primaryKey: true, autoIncrement: true })
  id: number;

  @Column({ type: DataType.INTEGER, allowNull: false, field: 'event_id' })
  eventId: number;

  @Column({ type: DataType.INTEGER, allowNull: false, field: 'user_id' })
  userId: number;

  /**
   * No `allowNull: false` here: Sequelize would refuse the INSERT ("cannot be
   * null") before the database could apply its DEFAULT 'confirmed'. The column
   * is NOT NULL in the database, which is where the rule lives.
   */
  @Column({ type: DataType.STRING(20) })
  status: RegistrationStatus;

  @Column({ type: DataType.DATE, field: 'registered_at' })
  registeredAt: Date;

  @Column({ type: DataType.DATE, field: 'cancelled_at' })
  cancelledAt: Date | null;
}

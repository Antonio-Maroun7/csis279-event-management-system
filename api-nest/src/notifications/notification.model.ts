import { Column, DataType, Model, Table } from 'sequelize-typescript';
import { NotificationKind } from './notification-kind.enum.js';

/**
 * Sequelize model of the `notifications` table. The rows are created by the
 * database (migration 011); the API only reads them and marks them as read
 * (trigger trg_notifications_only_mark_read refuses any other change).
 */
@Table({ tableName: 'notifications', timestamps: false })
export class Notification extends Model {
  @Column({ type: DataType.INTEGER, primaryKey: true, autoIncrement: true })
  id: number;

  @Column({ type: DataType.INTEGER, allowNull: false, field: 'user_id' })
  userId: number;

  @Column({ type: DataType.INTEGER, allowNull: false, field: 'event_id' })
  eventId: number;

  @Column({ type: DataType.STRING(30), allowNull: false })
  type: NotificationKind;

  @Column({ type: DataType.TEXT, allowNull: false })
  message: string;

  @Column({ type: DataType.BOOLEAN, allowNull: false, field: 'is_read' })
  isRead: boolean;

  @Column({ type: DataType.DATE, field: 'created_at' })
  createdAt: Date;
}

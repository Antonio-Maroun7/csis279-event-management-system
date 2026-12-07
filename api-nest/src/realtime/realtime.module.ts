import { Module } from '@nestjs/common';
import { PgListenerService } from './pg-listener.service.js';

/**
 * Real time from the database: the ONE PostgreSQL connection that LISTENs to
 * the pg_notify channels (PgListenerService). Imported by the features that
 * push live updates: notifications (notification_added) and events
 * (event_seats_changed). A module is a singleton in Nest, so every importer
 * shares the same connection.
 */
@Module({
  providers: [PgListenerService],
  exports: [PgListenerService],
})
export class RealtimeModule {}

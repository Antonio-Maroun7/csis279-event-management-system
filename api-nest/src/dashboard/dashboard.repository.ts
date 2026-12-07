import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';

/** The JSON document of admin_dashboard_stats() (migration 014), as PostgreSQL sends it. */
export interface DashboardStatsRow {
  usersByRole: { role: string; count: number }[];
  totalUsers: number;
  newUsersLast30Days: number;
  eventsByStatus: { status: string; count: number }[];
  upcomingNext7Days: number;
  confirmedRegistrations: number;
  cancelledRegistrations: number;
  checkInRate: number | string;
  registrationsPerDay: { day: string; count: number }[];
  topCategories: { id: number; name: string; count: number }[];
  topVenues: { id: number; name: string; city: string; count: number }[];
  generatedAt: string;
}

/**
 * Database access of the admin dashboard: every number is computed by the
 * SQL function admin_dashboard_stats() (migration 014).
 */
@Injectable()
export class DashboardRepository {
  /**
   * Creates the DashboardRepository; Nest provides the dependencies.
   * @param sequelize the Sequelize (injected by Nest)
   */
  constructor(private readonly sequelize: Sequelize) {}

  /**
   * @returns the platform statistics, one JSON document
   */
  async getStats(): Promise<DashboardStatsRow> {
    const row = await this.sequelize.query<{ stats: DashboardStatsRow }>(
      'SELECT public.admin_dashboard_stats() AS stats',
      { type: QueryTypes.SELECT, plain: true },
    );
    return row!.stats;
  }
}

import { Injectable } from '@nestjs/common';
import { EventStatus } from '../events/event-status.enum.js';
import {
  DashboardRepository,
  DashboardStatsRow,
} from './dashboard.repository.js';

/** The admin dashboard as the GraphQL type AdminDashboard expects it. */
export interface AdminDashboard {
  usersByRole: { role: string; count: number }[];
  totalUsers: number;
  newUsersLast30Days: number;
  eventsByStatus: { status: EventStatus; count: number }[];
  upcomingNext7Days: number;
  confirmedRegistrations: number;
  cancelledRegistrations: number;
  checkInRate: number;
  registrationsPerDay: { day: string; count: number }[];
  topCategories: { id: number; name: string; count: number }[];
  topVenues: { id: number; name: string; city: string; count: number }[];
  generatedAt: Date;
}

/**
 * Turns the JSON of admin_dashboard_stats() into the GraphQL shape: the
 * statuses become the EventStatus enum, the rate a number (PostgreSQL's
 * numeric arrives as text), the date a Date. No number is computed here.
 * @param row the JSON document of the database
 * @returns the dashboard
 */
export const toAdminDashboard = (row: DashboardStatsRow): AdminDashboard => ({
  ...row,
  eventsByStatus: row.eventsByStatus.map((item) => ({
    status: item.status as EventStatus,
    count: item.count,
  })),
  checkInRate: Number(row.checkInRate),
  generatedAt: new Date(row.generatedAt),
});

/**
 * The admin dashboard. WHO may see it is checked by the resolver
 * (dashboard:read); WHAT the numbers mean is defined in SQL (migration 014).
 */
@Injectable()
export class DashboardService {
  /**
   * Creates the DashboardService; Nest provides the dependencies.
   * @param dashboardRepository the DashboardRepository (injected by Nest)
   */
  constructor(private readonly dashboardRepository: DashboardRepository) {}

  /**
   * @returns the platform statistics
   */
  async getAdminDashboard(): Promise<AdminDashboard> {
    return toAdminDashboard(await this.dashboardRepository.getStats());
  }
}

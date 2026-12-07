import { Module } from '@nestjs/common';
import { DashboardRepository } from './dashboard.repository.js';
import { DashboardService } from './dashboard.service.js';
import { DashboardResolver } from './graphql/dashboard.resolver.js';

/**
 * Admin dashboard: the platform statistics computed by the SQL function
 * admin_dashboard_stats() (migration 014), behind the permission dashboard:read.
 */
@Module({
  providers: [DashboardService, DashboardRepository, DashboardResolver],
})
export class DashboardModule {}

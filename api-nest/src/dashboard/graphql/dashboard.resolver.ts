import { Query, Resolver } from '@nestjs/graphql';
import { RequirePermissions } from '../../permissions/require-permissions.decorator.js';
import { AdminDashboard, DashboardService } from '../dashboard.service.js';
import { AdminDashboardType } from './admin-dashboard.type.js';

/** The admin dashboard (permission dashboard:read, admins only by default). */
@Resolver()
export class DashboardResolver {
  /**
   * Creates the DashboardResolver; Nest provides the dependencies.
   * @param dashboardService the DashboardService (injected by Nest)
   */
  constructor(private readonly dashboardService: DashboardService) {}

  /**
   * @returns the platform statistics
   */
  @Query(() => AdminDashboardType, {
    description:
      'Platform statistics for the admin dashboard (needs dashboard:read)',
  })
  @RequirePermissions('dashboard:read')
  adminDashboard(): Promise<AdminDashboard> {
    return this.dashboardService.getAdminDashboard();
  }
}

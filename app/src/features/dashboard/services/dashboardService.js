import graphqlFetch from "../../../shared/api/graphqlFetch";

/**
 * query adminDashboard (needs dashboard:read): the platform statistics,
 * computed by the database (SQL function admin_dashboard_stats, migration 014).
 * @returns {Promise<{ totalUsers: number, newUsersLast30Days: number,
 *   upcomingNext7Days: number, confirmedRegistrations: number,
 *   cancelledRegistrations: number, checkInRate: number, generatedAt: string,
 *   usersByRole: Array<{ role: string, count: number }>,
 *   eventsByStatus: Array<{ status: string, count: number }>,
 *   registrationsPerDay: Array<{ day: string, count: number }>,
 *   topCategories: Array<{ id: number, name: string, count: number }>,
 *   topVenues: Array<{ id: number, name: string, city: string, count: number }> }>}
 * @throws {ApiError} FORBIDDEN without dashboard:read
 */
export const getAdminDashboard = async () => {
  const data = await graphqlFetch(
    `query AdminDashboard {
      adminDashboard {
        totalUsers newUsersLast30Days upcomingNext7Days
        confirmedRegistrations cancelledRegistrations checkInRate generatedAt
        usersByRole { role count }
        eventsByStatus { status count }
        registrationsPerDay { day count }
        topCategories { id name count }
        topVenues { id name city count }
      }
    }`,
  );
  return data.adminDashboard;
};

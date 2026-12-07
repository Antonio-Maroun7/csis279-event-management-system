import { EventStatus } from '../events/event-status.enum.js';
import {
  DashboardRepository,
  DashboardStatsRow,
} from './dashboard.repository.js';
import { DashboardService, toAdminDashboard } from './dashboard.service.js';

// what admin_dashboard_stats() returns (numeric arrives as text from pg)
const row: DashboardStatsRow = {
  usersByRole: [{ role: 'attendee', count: 3 }],
  totalUsers: 6,
  newUsersLast30Days: 1,
  eventsByStatus: [
    { status: 'draft', count: 0 },
    { status: 'published', count: 2 },
  ],
  upcomingNext7Days: 1,
  confirmedRegistrations: 4,
  cancelledRegistrations: 1,
  checkInRate: '66.7',
  registrationsPerDay: [{ day: '2026-12-07', count: 2 }],
  topCategories: [{ id: 1, name: 'Technology', count: 3 }],
  topVenues: [{ id: 2, name: 'Hall', city: 'Koura', count: 3 }],
  generatedAt: '2026-12-07T14:08:24.988893+00:00',
};

describe('toAdminDashboard', () => {
  it('passes the numbers on and only converts their types', () => {
    const dashboard = toAdminDashboard(row);

    expect(dashboard.checkInRate).toBe(66.7);
    expect(dashboard.generatedAt).toEqual(new Date('2026-12-07T14:08:24.988Z'));
    expect(dashboard.eventsByStatus).toEqual([
      { status: EventStatus.DRAFT, count: 0 },
      { status: EventStatus.PUBLISHED, count: 2 },
    ]);
    expect(dashboard.registrationsPerDay).toEqual(row.registrationsPerDay);
    expect(dashboard.topVenues).toEqual(row.topVenues);
    expect(dashboard.totalUsers).toBe(6);
  });
});

describe('DashboardService', () => {
  it('reads the statistics from the SQL function through the repository', async () => {
    const getStats = vi.fn().mockResolvedValue(row);
    const service = new DashboardService({
      getStats,
    } as unknown as DashboardRepository);

    const dashboard = await service.getAdminDashboard();

    expect(getStats).toHaveBeenCalledTimes(1);
    expect(dashboard.confirmedRegistrations).toBe(4);
  });
});

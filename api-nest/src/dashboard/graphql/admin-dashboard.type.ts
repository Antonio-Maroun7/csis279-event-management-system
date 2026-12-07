import { Field, Float, Int, ObjectType } from '@nestjs/graphql';
import { EventStatus } from '../../events/event-status.enum.js';

/** GraphQL type `RoleCount`: how many users have a role. */
@ObjectType('RoleCount', { description: 'Users having one role' })
export class RoleCountType {
  @Field({ description: 'The role name, e.g. "attendee"' })
  role: string;

  @Field(() => Int, { description: 'Users with this role' })
  count: number;
}

/** GraphQL type `StatusCount`: how many events have a status. */
@ObjectType('StatusCount', { description: 'Events in one status' })
export class StatusCountType {
  @Field(() => EventStatus, { description: 'The status' })
  status: EventStatus;

  @Field(() => Int, { description: 'Events in this status' })
  count: number;
}

/** GraphQL type `DayCount`: registrations of one day. */
@ObjectType('DayCount', { description: 'Registrations made on one day' })
export class DayCountType {
  @Field({ description: 'The day, YYYY-MM-DD (time zone of the database)' })
  day: string;

  @Field(() => Int, { description: 'Registrations made that day (any status)' })
  count: number;
}

/** GraphQL type `RankedCategory`: a category of the top 5. */
@ObjectType('RankedCategory', {
  description: 'A category ranked by confirmed registrations',
})
export class RankedCategoryType {
  @Field(() => Int, { description: 'The category id' })
  id: number;

  @Field({ description: 'The category name' })
  name: string;

  @Field(() => Int, {
    description: 'Confirmed registrations to its events',
  })
  count: number;
}

/** GraphQL type `RankedVenue`: a venue of the top 5. */
@ObjectType('RankedVenue', {
  description: 'A venue ranked by confirmed registrations',
})
export class RankedVenueType {
  @Field(() => Int, { description: 'The venue id' })
  id: number;

  @Field({ description: 'The venue name' })
  name: string;

  @Field({ description: 'Its city' })
  city: string;

  @Field(() => Int, {
    description: 'Confirmed registrations to its events',
  })
  count: number;
}

/** GraphQL type `AdminDashboard`: the platform statistics (SQL function admin_dashboard_stats). */
@ObjectType('AdminDashboard', {
  description:
    'Platform statistics, computed by the database (migration 014, function admin_dashboard_stats)',
})
export class AdminDashboardType {
  @Field(() => [RoleCountType], {
    description: 'Users per role (a user with two roles counts in both)',
  })
  usersByRole: RoleCountType[];

  @Field(() => Int, { description: 'All the accounts' })
  totalUsers: number;

  @Field(() => Int, { description: 'Accounts created in the last 30 days' })
  newUsersLast30Days: number;

  @Field(() => [StatusCountType], {
    description: 'Events per status (every status listed, 0 when none)',
  })
  eventsByStatus: StatusCountType[];

  @Field(() => Int, {
    description: 'Published events starting in the next 7 days',
  })
  upcomingNext7Days: number;

  @Field(() => Int, { description: 'Confirmed registrations' })
  confirmedRegistrations: number;

  @Field(() => Int, { description: 'Cancelled registrations' })
  cancelledRegistrations: number;

  @Field(() => Float, {
    description:
      'Checked-in tickets / confirmed registrations of the events that are over (not cancelled), 0-100',
  })
  checkInRate: number;

  @Field(() => [DayCountType], {
    description:
      'Registrations per day, the last 30 days, oldest first, zeros included',
  })
  registrationsPerDay: DayCountType[];

  @Field(() => [RankedCategoryType], {
    description: 'Top 5 categories by confirmed registrations',
  })
  topCategories: RankedCategoryType[];

  @Field(() => [RankedVenueType], {
    description: 'Top 5 venues by confirmed registrations',
  })
  topVenues: RankedVenueType[];

  @Field({ description: 'When the numbers were computed' })
  generatedAt: Date;
}

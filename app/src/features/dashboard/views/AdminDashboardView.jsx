import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import Button from "../../../shared/components/ui/Button";
import EmptyState from "../../../shared/components/ui/EmptyState";
import PageHeader from "../../../shared/components/ui/PageHeader";
import Spinner from "../../../shared/components/ui/Spinner";
import StatCard from "../../../shared/components/ui/StatCard";
import { ROLE_LABELS } from "../../../shared/config/roles";
import { formatDateTime, formatNumber } from "../../../shared/utils/format";
import { EVENT_STATUS } from "../../events/eventFormat";
import BarList from "../components/BarList";
import RegistrationsChart from "../components/RegistrationsChart";
import {
  fetchAdminDashboard,
  selectDashboard,
  selectDashboardLoading,
} from "../store/dashboardSlice";

/**
 * Admin dashboard (/admin/dashboard, dashboard:read; the admin's home page):
 * the platform numbers computed by the database (migration 014) as stat
 * cards, the registrations of the last 30 days, the top categories and
 * venues, and the users / events breakdowns, each with a link to its page.
 * The numbers are cached for 3 minutes; "Refresh" reloads them now.
 * @returns {JSX.Element}
 */
const AdminDashboardView = () => {
  const dispatch = useDispatch();
  const { data, status, error, errorCode } = useSelector(selectDashboard);
  const loading = useSelector(selectDashboardLoading);

  useEffect(() => {
    dispatch(fetchAdminDashboard());
  }, [dispatch]);

  const refresh = () => dispatch(fetchAdminDashboard({ force: true }));

  if (loading) {
    return (
      <div className="card">
        <Spinner label="Loading the dashboard..." />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="card">
        <EmptyState
          icon="!"
          title={
            errorCode === "FORBIDDEN"
              ? "You cannot see the dashboard"
              : "Could not load the dashboard"
          }
          text={error}
          action={
            errorCode === "FORBIDDEN" ? (
              <Button to="/events">Back to events</Button>
            ) : (
              <Button onClick={refresh}>Try again</Button>
            )
          }
        />
      </div>
    );
  }

  const registrations =
    data.confirmedRegistrations + data.cancelledRegistrations;

  return (
    <>
      <PageHeader
        eyebrow="SYSTEM ADMINISTRATION"
        title="Dashboard"
        subtitle={`Platform overview · updated ${formatDateTime(data.generatedAt)}`}
        actions={
          <Button
            variant="secondary"
            onClick={refresh}
            loading={status === "loading"}
          >
            Refresh
          </Button>
        }
      />

      <div className="grid grid-4">
        <StatCard
          label="Users"
          value={formatNumber(data.totalUsers)}
          icon="◎"
          hint={`${formatNumber(data.newUsersLast30Days)} new in the last 30 days`}
        />
        <StatCard
          label="Upcoming events"
          value={formatNumber(data.upcomingNext7Days)}
          icon="▦"
          hint="Published, starting in the next 7 days"
        />
        <StatCard
          label="Confirmed registrations"
          value={formatNumber(data.confirmedRegistrations)}
          icon="✓"
          hint={`${formatNumber(data.cancelledRegistrations)} cancelled of ${formatNumber(registrations)}`}
        />
        <StatCard
          label="Check-in rate"
          value={`${data.checkInRate}%`}
          icon="%"
          hint="Of the events that are over"
        />
      </div>

      <div className="mt-4">
        <RegistrationsChart days={data.registrationsPerDay} />
      </div>

      <div className="grid grid-2 mt-4">
        <BarList
          title="Top categories"
          emptyText="No confirmed registration yet."
          link={{ to: "/admin/categories", label: "Manage categories" }}
          items={data.topCategories.map((item) => ({
            key: item.id,
            label: item.name,
            value: item.count,
          }))}
        />
        <BarList
          title="Top venues"
          emptyText="No confirmed registration yet."
          link={{ to: "/admin/venues", label: "Manage venues" }}
          items={data.topVenues.map((item) => ({
            key: item.id,
            label: item.name,
            sublabel: item.city,
            value: item.count,
          }))}
        />
        <BarList
          title="Events by status"
          emptyText="No event yet."
          link={{ to: "/events", label: "Browse events" }}
          items={data.eventsByStatus.map((item) => ({
            key: item.status,
            label: EVENT_STATUS[item.status]?.label ?? item.status,
            value: item.count,
          }))}
        />
        <BarList
          title="Users by role"
          emptyText="No user yet."
          link={{ to: "/admin/users", label: "Manage users" }}
          items={data.usersByRole.map((item) => ({
            key: item.role,
            label: ROLE_LABELS[item.role] ?? item.role,
            value: item.count,
          }))}
        />
      </div>
    </>
  );
};

export default AdminDashboardView;

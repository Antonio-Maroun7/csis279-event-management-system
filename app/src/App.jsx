import { Route, Routes } from "react-router-dom";
import GuestRoute from "./shared/components/routing/GuestRoute";
import ProtectedRoute from "./shared/components/routing/ProtectedRoute";
import PermissionRoute from "./shared/components/routing/PermissionRoute";
import HomeRedirect from "./shared/components/routing/HomeRedirect";
import RoleLayout from "./shared/components/layout/RoleLayout";
import NotFoundView from "./shared/views/NotFoundView";
import LoginView from "./features/auth/views/LoginView";
import RegisterView from "./features/auth/views/RegisterView";
import TwoFactorVerifyView from "./features/auth/views/TwoFactorVerifyView";
import ProfileView from "./features/users/views/ProfileView";
import AdminUsersView from "./features/users/views/AdminUsersView";
import AdminRolesView from "./features/roles/views/AdminRolesView";
import SecuritySettingsView from "./features/twoFactor/views/SecuritySettingsView";
import AdminCategoriesView from "./features/categories/views/AdminCategoriesView";
import AdminVenuesView from "./features/venues/views/AdminVenuesView";
import EventsView from "./features/events/views/EventsView";
import EventDetailsView from "./features/events/views/EventDetailsView";
import OrganizerDashboardView from "./features/events/views/OrganizerDashboardView";
import EventFormView from "./features/events/views/EventFormView";
import MyTicketsView from "./features/registrations/views/MyTicketsView";
import AttendeesView from "./features/registrations/views/AttendeesView";
import NotificationsView from "./features/notifications/views/NotificationsView";

/**
 * Every route of the app. Visitors only reach the guest pages; logged-in
 * users get RoleLayout, and pages that need a permission are wrapped in a
 * PermissionRoute (the API checks the same permission on every request).
 * @returns {JSX.Element}
 */
function App() {
  return (
    <Routes>
      {/* only for visitors who are not logged in */}
      <Route element={<GuestRoute />}>
        <Route path="/login" element={<LoginView />} />
        <Route path="/register" element={<RegisterView />} />
        <Route path="/2fa" element={<TwoFactorVerifyView />} />
      </Route>

      {/* everything below needs a logged-in user */}
      <Route element={<ProtectedRoute />}>
        <Route element={<RoleLayout />}>
          <Route path="/" element={<HomeRedirect />} />
          <Route path="/profile" element={<ProfileView />} />
          <Route path="/security" element={<SecuritySettingsView />} />
          <Route path="/notifications" element={<NotificationsView />} />
          <Route path="/events" element={<EventsView />} />
          <Route path="/events/:id" element={<EventDetailsView />} />

          {/* attendees: their tickets */}
          <Route element={<PermissionRoute permission="registrations:create" />}>
            <Route path="/my-tickets" element={<MyTicketsView />} />
          </Route>

          {/* organizers (and admins: they have every permission) */}
          <Route element={<PermissionRoute permission="events:create" />}>
            <Route
              path="/organizer/dashboard"
              element={<OrganizerDashboardView />}
            />
            <Route path="/organizer/events/new" element={<EventFormView />} />
            <Route
              path="/organizer/events/:id/edit"
              element={<EventFormView />}
            />
            <Route
              path="/organizer/events/:id/attendees"
              element={<AttendeesView />}
            />
          </Route>

          {/* admin pages: each one needs its own permission */}
          <Route element={<PermissionRoute permission="users:read" />}>
            <Route path="/admin/users" element={<AdminUsersView />} />
          </Route>
          <Route element={<PermissionRoute permission="roles:read" />}>
            <Route path="/admin/roles" element={<AdminRolesView />} />
          </Route>
          <Route element={<PermissionRoute permission="categories:create" />}>
            <Route path="/admin/categories" element={<AdminCategoriesView />} />
          </Route>
          <Route element={<PermissionRoute permission="venues:create" />}>
            <Route path="/admin/venues" element={<AdminVenuesView />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<NotFoundView />} />
    </Routes>
  );
}

export default App;

import { lazy, Suspense } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import Spinner from "./shared/components/ui/Spinner";
import ErrorBoundary from "./shared/components/ErrorBoundary";
import GuestRoute from "./shared/components/routing/GuestRoute";
import ProtectedRoute from "./shared/components/routing/ProtectedRoute";
import PermissionRoute from "./shared/components/routing/PermissionRoute";
import HomeRedirect from "./shared/components/routing/HomeRedirect";
import SessionLayout from "./shared/components/layout/SessionLayout";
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

// the camera pages (and the QR decoder they bring) load only when opened
const FaceEnrollmentView = lazy(
  () => import("./features/faceRecognition/views/FaceEnrollmentView"),
);
const AdminDashboardView = lazy(
  () => import("./features/dashboard/views/AdminDashboardView"),
);
const DoorCheckInView = lazy(
  () => import("./features/faceRecognition/views/DoorCheckInView"),
);

/**
 * Every route of the app. Visitors only reach the guest pages; logged-in
 * users get RoleLayout (visitors get PublicLayout on the public pages: /,
 * /events, /events/:id), and pages that need a permission are wrapped in a
 * PermissionRoute (the API checks the same permission on every request).
 * The camera pages are loaded lazily (Suspense shows a spinner meanwhile).
 * A render error in any page shows the ErrorBoundary page; its key is the
 * path, so navigating to another page resets it.
 * @returns {JSX.Element}
 */
function App() {
  const location = useLocation();

  return (
    <ErrorBoundary key={location.pathname}>
      <Suspense
        fallback={
          <div className="page-loader">
            <Spinner label="Loading..." />
          </div>
        }
      >
        <Routes>
          {/* only for visitors who are not logged in */}
          <Route element={<GuestRoute />}>
            <Route path="/login" element={<LoginView />} />
            <Route path="/register" element={<RegisterView />} />
            <Route path="/2fa" element={<TwoFactorVerifyView />} />
          </Route>

          {/* every other page: RoleLayout for users, PublicLayout for visitors */}
          <Route element={<SessionLayout />}>
            {/* public: visitors can browse the events without an account */}
            <Route
              path="/"
              element={<HomeRedirect visitor={<EventsView />} />}
            />
            <Route path="/events" element={<EventsView />} />
            <Route path="/events/:id" element={<EventDetailsView />} />

            {/* everything below needs a logged-in user */}
            <Route element={<ProtectedRoute />}>
              <Route path="/profile" element={<ProfileView />} />
              <Route path="/security" element={<SecuritySettingsView />} />
              <Route path="/notifications" element={<NotificationsView />} />
              <Route path="/face-check-in" element={<FaceEnrollmentView />} />

              {/* attendees: their tickets */}
              <Route
                element={<PermissionRoute permission="registrations:create" />}
              >
                <Route path="/my-tickets" element={<MyTicketsView />} />
              </Route>

              {/* organizers (and admins: they have every permission) */}
              <Route element={<PermissionRoute permission="events:create" />}>
                <Route
                  path="/organizer/dashboard"
                  element={<OrganizerDashboardView />}
                />
                <Route
                  path="/organizer/events/new"
                  element={<EventFormView />}
                />
                <Route
                  path="/organizer/events/:id/edit"
                  element={<EventFormView />}
                />
                <Route
                  path="/organizer/events/:id/attendees"
                  element={<AttendeesView />}
                />
                <Route
                  path="/organizer/events/:id/check-in"
                  element={<DoorCheckInView />}
                />
              </Route>

              {/* admin pages: each one needs its own permission */}
              <Route element={<PermissionRoute permission="dashboard:read" />}>
                <Route
                  path="/admin/dashboard"
                  element={<AdminDashboardView />}
                />
              </Route>
              <Route element={<PermissionRoute permission="users:read" />}>
                <Route path="/admin/users" element={<AdminUsersView />} />
              </Route>
              <Route element={<PermissionRoute permission="roles:read" />}>
                <Route path="/admin/roles" element={<AdminRolesView />} />
              </Route>
              <Route
                element={<PermissionRoute permission="categories:create" />}
              >
                <Route
                  path="/admin/categories"
                  element={<AdminCategoriesView />}
                />
              </Route>
              <Route element={<PermissionRoute permission="venues:create" />}>
                <Route path="/admin/venues" element={<AdminVenuesView />} />
              </Route>
            </Route>
          </Route>

          <Route path="*" element={<NotFoundView />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}

export default App;

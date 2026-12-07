import useAuth from "../../../features/auth/context/useAuth";
import useNotificationSubscription from "../../../features/notifications/hooks/useNotificationSubscription";
import AppLayout from "./AppLayout";
import DashboardLayout from "./DashboardLayout";

/**
 * Attendees get the top-bar layout, organizers and admins get the sidebar layout.
 * The live notification subscription is mounted here, once for both layouts.
 */
const RoleLayout = () => {
  const { user } = useAuth();
  useNotificationSubscription();
  return user.role === "attendee" ? <AppLayout /> : <DashboardLayout />;
};

export default RoleLayout;

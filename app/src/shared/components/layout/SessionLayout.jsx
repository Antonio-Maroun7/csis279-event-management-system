import useAuth from "../../../features/auth/context/useAuth";
import Spinner from "../ui/Spinner";
import PublicLayout from "./PublicLayout";
import RoleLayout from "./RoleLayout";

/**
 * The layout of every page except login / register / 2FA: logged-in users get
 * their role's layout (RoleLayout: bell, live notifications, user menu),
 * visitors get the PublicLayout. One layout route for all pages, so moving
 * between public and private pages never remounts the bell or the live
 * subscription. Private pages are wrapped in a ProtectedRoute inside it.
 * @returns {JSX.Element}
 */
const SessionLayout = () => {
  const { user, loading } = useAuth();

  // the saved token is still being checked after a page refresh
  if (loading) {
    return (
      <div className="page-loader">
        <Spinner label="Loading..." />
      </div>
    );
  }

  return user ? <RoleLayout /> : <PublicLayout />;
};

export default SessionLayout;

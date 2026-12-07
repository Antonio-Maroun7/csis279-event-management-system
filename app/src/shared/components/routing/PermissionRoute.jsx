import { Navigate, Outlet } from "react-router-dom";
import useAuth from "../../../features/auth/context/useAuth";

/**
 * Wraps routes that need a permission (goes inside ProtectedRoute, so the
 * user is logged in). Without it, the user goes to /events, which every
 * logged-in user can open: sending them to "/" could loop forever when their
 * role's home page is the very page they lack the permission for.
 *
 *   <Route element={<PermissionRoute permission="venues:create" />}>
 *
 * Only hides pages: the API checks the same permission on every request.
 * @param {{ permission: string }} props a code like "events:create"
 * @returns {JSX.Element} the nested routes, or a redirect to /events
 */
const PermissionRoute = ({ permission }) => {
  const { can } = useAuth();

  return can(permission) ? <Outlet /> : <Navigate to="/events" replace />;
};

export default PermissionRoute;

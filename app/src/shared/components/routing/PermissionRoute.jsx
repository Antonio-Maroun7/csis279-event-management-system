import { Navigate, Outlet } from "react-router-dom";
import useAuth from "../../../features/auth/context/useAuth";

/**
 * Wraps routes that need a permission (goes inside ProtectedRoute, so the
 * user is logged in). Without it, the user goes back to their home page.
 *
 *   <Route element={<PermissionRoute permission="venues:create" />}>
 *
 * Only hides pages: the API checks the same permission on every request.
 * @param {{ permission: string }} props a code like "events:create"
 */
const PermissionRoute = ({ permission }) => {
  const { can } = useAuth();

  return can(permission) ? <Outlet /> : <Navigate to="/" replace />;
};

export default PermissionRoute;

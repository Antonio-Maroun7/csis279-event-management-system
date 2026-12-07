import { Navigate, Outlet, useLocation } from "react-router-dom";
import useAuth from "../../../features/auth/context/useAuth";
import { getHomePath } from "../../config/roles";

// the pages of this route: never a target after login (it would loop)
const GUEST_PAGES = ["/login", "/register", "/2fa"];

/**
 * Only an internal page of the app may be a "come back here" target:
 * "/events/5" yes; "//evil.com", "https://..." or the guest pages themselves no.
 * @param {{ pathname?: string, search?: string, hash?: string }|undefined} from
 *   the location saved by ProtectedRoute / PublicLayout / the registration box
 * @returns {Object|null} the same location, or null when it can't be used
 */
const safeFrom = (from) => {
  const path = from?.pathname;
  if (
    typeof path !== "string" ||
    !path.startsWith("/") ||
    path.startsWith("//")
  ) {
    return null;
  }
  return GUEST_PAGES.includes(path) ? null : from;
};

/**
 * Login, register and 2FA pages: once the user is logged in, send them to the
 * page they were trying to reach (remembered by ProtectedRoute, PublicLayout or
 * the registration box), or to their home page.
 * @returns {JSX.Element|null} the nested routes for visitors, a redirect for users
 */
const GuestRoute = () => {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return null;
  }

  if (user) {
    const from = safeFrom(location.state?.from);
    // keep the query string and hash too (/events/5?tab=x)
    const target = from
      ? `${from.pathname}${from.search ?? ""}${from.hash ?? ""}`
      : getHomePath(user.role);
    return <Navigate to={target} replace />;
  }

  return <Outlet />;
};

export default GuestRoute;

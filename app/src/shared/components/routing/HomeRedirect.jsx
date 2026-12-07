import { Navigate } from "react-router-dom";
import useAuth from "../../../features/auth/context/useAuth";
import { getHomePath } from "../../config/roles";

/**
 * "/": a logged-in user goes to their role's home page; a visitor sees
 * `visitor` (the public events list) right here.
 *
 *   <Route path="/" element={<HomeRedirect visitor={<EventsView />} />} />
 *
 * @param {Object} props
 * @param {React.ReactNode} [props.visitor] what a visitor sees on "/"
 * @returns {JSX.Element} the redirect, or the visitor page
 */
const HomeRedirect = ({ visitor = null }) => {
  const { user } = useAuth();
  if (!user) {
    return visitor ?? <Navigate to="/events" replace />;
  }
  return <Navigate to={getHomePath(user.role)} replace />;
};

export default HomeRedirect;

import { NavLink, Outlet, useLocation } from "react-router-dom";
import Button from "../ui/Button";
import BrandLogo from "../ui/BrandLogo";
import MobileBottomNav from "./MobileBottomNav";

// what a visitor can open without an account
const VISITOR_ITEMS = [
  { to: "/events", label: "Events", icon: "⌂" },
  { to: "/login", label: "Sign in", icon: "→" },
];

/**
 * Layout of visitors (not logged in) on the public pages (/, /events,
 * /events/:id): the same top bar as the attendee layout, with "Sign in" and
 * "Create account" instead of the user menu, and no notification bell.
 * The sign-in links remember the current page, so the visitor comes back to
 * it after logging in.
 * @returns {JSX.Element}
 */
const PublicLayout = () => {
  const location = useLocation();
  // GuestRoute sends the user back here after login / register / 2FA
  const back = { from: location };

  return (
    <div className="app">
      <header className="topbar">
        <BrandLogo />
        <nav className="nav" aria-label="Main navigation">
          <NavLink to="/events">Events</NavLink>
        </nav>
        <div className="actions public-actions">
          <Button variant="ghost" size="sm" to="/login" state={back}>
            Sign in
          </Button>
          <Button size="sm" to="/register" state={back}>
            Create account
          </Button>
        </div>
      </header>

      <main className="container">
        <Outlet />
      </main>

      <MobileBottomNav items={VISITOR_ITEMS} />
    </div>
  );
};

export default PublicLayout;

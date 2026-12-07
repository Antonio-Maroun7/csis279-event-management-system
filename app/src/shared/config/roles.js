/**
 * Everything that depends on the user role lives here:
 * labels, badge colors, navigation links and the home page of each role.
 * Later steps only add new links to NAV_ITEMS.
 */

export const ROLES = ["attendee", "organizer", "admin"];

/** The label shown for each main role. */
export const ROLE_LABELS = {
  attendee: "Attendee",
  organizer: "Organizer",
  admin: "Administrator",
};

/** The Badge color of each main role. */
export const ROLE_COLORS = {
  attendee: "blue",
  organizer: "purple",
  admin: "amber",
};

/** The navigation links (top bar, sidebar, phone bar) of each main role. */
export const NAV_ITEMS = {
  // navigation items for each role
  attendee: [
    { to: "/events", label: "Events", icon: "⌂" },
    { to: "/my-tickets", label: "My tickets", icon: "▤" },
    { to: "/face-check-in", label: "Face check-in", icon: "☺" },
    { to: "/profile", label: "Profile", icon: "◉" },
  ], // navigation items for attendee role
  organizer: [
    { to: "/organizer/dashboard", label: "Dashboard", icon: "▦" },
    { to: "/organizer/events/new", label: "Create event", icon: "＋" },
    { to: "/events", label: "Events", icon: "▦" },
    { to: "/profile", label: "Profile", icon: "◉" },
  ], // navigation items for organizer role
  admin: [
    { to: "/admin/dashboard", label: "Dashboard", icon: "▦" },
    { to: "/admin/users", label: "Users", icon: "◎" },
    { to: "/admin/roles", label: "Roles", icon: "✦" },
    { to: "/admin/venues", label: "Venues", icon: "⌂" },
    { to: "/admin/categories", label: "Categories", icon: "#" },
    { to: "/profile", label: "Profile", icon: "◉" },
  ], // navigation items for admin role
};

// highest first: a user with several roles gets the layout of the highest one
const ROLE_ORDER = ["admin", "organizer", "attendee"];

/**
 * The main role decides the layout, the menu and the home page.
 * A user can have several roles (and admins can create new ones), so the
 * highest known one is used; any other role works like "attendee".
 * @param {Array<{ name: string }>} roles the user's roles from the API
 * @returns {"admin"|"organizer"|"attendee"}
 */
export const getMainRole = (roles = []) => {
  const names = roles.map((role) => role.name.toLowerCase());
  return ROLE_ORDER.find((role) => names.includes(role)) ?? "attendee";
};

/**
 * @param {"admin"|"organizer"|"attendee"} role the main role (getMainRole)
 * @returns {Array<{ to: string, label: string, icon: string }>} the links of the menu
 */
export const getNavItems = (role) => NAV_ITEMS[role] || [];

/**
 * The first page a user sees after logging in.
 * @param {"admin"|"organizer"|"attendee"} role the main role (getMainRole)
 * @returns {string} the path of the role's home page
 */
export const getHomePath = (role) => {
  if (role === "admin") return "/admin/dashboard";
  if (role === "organizer") return "/organizer/dashboard";
  return "/events";
};

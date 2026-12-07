import { screen } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { renderWithStore } from "../../../test/renderWithStore";
import Can from "../../../features/auth/components/Can";
import PermissionRoute from "./PermissionRoute";

/**
 * The /admin/users page behind its permission, and /events as the fallback.
 * @returns {JSX.Element}
 */
const AppRoutes = () => (
  <Routes>
    <Route element={<PermissionRoute permission="users:read" />}>
      <Route path="/admin/users" element={<h1>Users page</h1>} />
    </Route>
    <Route path="/events" element={<h1>Events page</h1>} />
  </Routes>
);

describe("PermissionRoute", () => {
  it("opens the page for a user with the permission", () => {
    renderWithStore(<AppRoutes />, {
      user: { id: 1, permissions: ["users:read"] },
      route: "/admin/users",
    });
    expect(
      screen.getByRole("heading", { name: "Users page" }),
    ).toBeInTheDocument();
  });

  it("sends a user without it to /events", () => {
    renderWithStore(<AppRoutes />, {
      user: { id: 4, permissions: ["registrations:create"] },
      route: "/admin/users",
    });
    expect(
      screen.getByRole("heading", { name: "Events page" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Users page")).not.toBeInTheDocument();
  });
});

describe("Can", () => {
  it("shows its children only with the permission", () => {
    const ui = (
      <>
        <Can permission="events:create">
          <button type="button">Create event</button>
        </Can>
        <Can permission="users:delete">
          <button type="button">Delete user</button>
        </Can>
      </>
    );
    renderWithStore(ui, { user: { id: 3, permissions: ["events:create"] } });
    expect(
      screen.getByRole("button", { name: "Create event" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Delete user" }),
    ).not.toBeInTheDocument();
  });
});

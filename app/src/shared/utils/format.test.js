import { describe, expect, it, vi } from "vitest";
import { compactFilter, getFullName, getInitials } from "./format";
import graphqlFetch from "../api/graphqlFetch";
import { getManagedEvents } from "../../features/events/services/eventService";

vi.mock("../api/graphqlFetch", () => ({
  default: vi.fn().mockResolvedValue({ myEvents: { items: [] } }),
}));

describe("compactFilter", () => {
  it('drops "", null and undefined, keeps 0 and false', () => {
    expect(
      compactFilter({
        search: "",
        status: null,
        city: undefined,
        page: 1,
        checkedIn: false,
        limit: 0,
      }),
    ).toEqual({ page: 1, checkedIn: false, limit: 0 });
  });

  it('regression: "All statuses" on the organizer dashboard sends no status (the API refuses "")', async () => {
    await getManagedEvents({ search: "", status: "", page: 1, limit: 10 });
    expect(graphqlFetch).toHaveBeenCalledWith(expect.any(String), {
      filter: { page: 1, limit: 10 },
    });
  });
});

describe("name helpers", () => {
  it("getFullName / getInitials use the camelCase fields of the API", () => {
    expect(getFullName({ firstName: "Sara", lastName: "Haddad" })).toBe(
      "Sara Haddad",
    );
    expect(getInitials("Sara", "Haddad")).toBe("SH");
    expect(getInitials("", "")).toBe("?");
  });
});

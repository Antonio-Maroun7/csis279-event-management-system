import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeStore } from "../../../test/renderWithStore";
import * as dashboardService from "../services/dashboardService";
import {
  FRESH_FOR_MS,
  fetchAdminDashboard,
  selectDashboard,
} from "./dashboardSlice";

vi.mock("../services/dashboardService");

describe("dashboardSlice", () => {
  beforeEach(() => vi.resetAllMocks());
  afterEach(() => vi.useRealTimers());

  it("reuses the numbers for 3 minutes; Refresh (force) reloads at once", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    dashboardService.getAdminDashboard.mockResolvedValue({ totalUsers: 6 });
    const store = makeStore({ id: 1 });

    await store.dispatch(fetchAdminDashboard());
    await store.dispatch(fetchAdminDashboard());
    expect(dashboardService.getAdminDashboard).toHaveBeenCalledTimes(1);

    await store.dispatch(fetchAdminDashboard({ force: true }));
    expect(dashboardService.getAdminDashboard).toHaveBeenCalledTimes(2);

    vi.setSystemTime(Date.now() + FRESH_FOR_MS + 1);
    await store.dispatch(fetchAdminDashboard());
    expect(dashboardService.getAdminDashboard).toHaveBeenCalledTimes(3);
  });

  it("keeps FORBIDDEN as an error code (the page shows an EmptyState)", async () => {
    dashboardService.getAdminDashboard.mockRejectedValue(
      Object.assign(new Error("You don't have permission to do this"), {
        code: "FORBIDDEN",
      }),
    );
    const store = makeStore({ id: 4 });
    await store.dispatch(fetchAdminDashboard());
    expect(selectDashboard(store.getState())).toMatchObject({
      status: "failed",
      errorCode: "FORBIDDEN",
    });
  });

  it("an answer for a previous admin never lands after logout", async () => {
    let release;
    dashboardService.getAdminDashboard.mockImplementation(
      () => new Promise((resolve) => (release = resolve)),
    );
    const store = makeStore({ id: 1 });
    const running = store.dispatch(fetchAdminDashboard());
    store.dispatch({ type: "auth/sessionEnded", payload: "logout" });
    release({ totalUsers: 6 });
    await running;
    expect(selectDashboard(store.getState()).data).toBeNull();
  });
});

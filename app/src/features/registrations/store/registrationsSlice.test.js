import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeStore } from "../../../test/renderWithStore";
import * as registrationService from "../services/registrationService";
import {
  cancelRegistration,
  fetchMyRegistration,
  fetchMyRegistrations,
  registerForEvent,
  registrationsInvalidated,
  selectMyRegistration,
  selectTickets,
} from "./registrationsSlice";

vi.mock("../services/registrationService");

const PAGE = {
  items: [{ id: 1 }],
  page: 1,
  limit: 10,
  total: 1,
  totalPages: 1,
  counts: { upcoming: 1, past: 0, cancelled: 0 },
};

describe("registrationsSlice", () => {
  beforeEach(() => vi.resetAllMocks());

  it("fetchMyRegistrations: a fresh answer is reused (condition), invalidation reloads", async () => {
    registrationService.getMyRegistrations.mockResolvedValue(PAGE);
    const store = makeStore({ id: 4 });
    const filter = { tab: "UPCOMING", page: 1, limit: 10 };

    await store.dispatch(fetchMyRegistrations(filter));
    await store.dispatch(fetchMyRegistrations(filter));
    expect(registrationService.getMyRegistrations).toHaveBeenCalledTimes(1);
    expect(selectTickets(store.getState())).toMatchObject({
      status: "succeeded",
      total: 1,
    });

    store.dispatch(registrationsInvalidated());
    await store.dispatch(fetchMyRegistrations(filter));
    expect(registrationService.getMyRegistrations).toHaveBeenCalledTimes(2);
  });

  it("only the latest request may write: a slow answer for another tab is ignored", async () => {
    let releaseSlow;
    registrationService.getMyRegistrations
      .mockImplementationOnce(
        () => new Promise((resolve) => (releaseSlow = resolve)),
      )
      .mockResolvedValueOnce({ ...PAGE, items: [{ id: 99 }] });
    const store = makeStore({ id: 4 });

    const slow = store.dispatch(fetchMyRegistrations({ tab: "PAST" }));
    await store.dispatch(fetchMyRegistrations({ tab: "UPCOMING" }));
    releaseSlow({ ...PAGE, items: [{ id: 1 }] });
    await slow;

    expect(selectTickets(store.getState()).items).toEqual([{ id: 99 }]);
  });

  it("registerForEvent stores the new ticket for that event; cancel removes it", async () => {
    registrationService.registerForEvent.mockResolvedValue({
      id: 5,
      ticket: { code: "EVT-AAAAAAA" },
    });
    registrationService.cancelRegistration.mockResolvedValue({
      id: 5,
      status: "CANCELLED",
    });
    const store = makeStore({ id: 4 });

    await store.dispatch(registerForEvent(12));
    expect(
      selectMyRegistration(store.getState(), 12).registration.ticket.code,
    ).toBe("EVT-AAAAAAA");
    // the seats of the event changed: the events cache is marked stale
    expect(store.getState().events.list.stale).toBe(true);

    await store.dispatch(cancelRegistration({ id: 5, eventId: 12 }));
    expect(selectMyRegistration(store.getState(), 12).registration).toBeNull();
  });

  it("a refused registration (sold out) marks the cached answer stale", async () => {
    registrationService.getMyRegistration.mockResolvedValue(null);
    registrationService.registerForEvent.mockRejectedValue(
      Object.assign(new Error("This event is sold out"), { code: "CONFLICT" }),
    );
    const store = makeStore({ id: 4 });
    await store.dispatch(fetchMyRegistration(12));

    const result = await store.dispatch(registerForEvent(12));

    expect(result.error.message).toBe("This event is sold out");
    expect(selectMyRegistration(store.getState(), 12).stale).toBe(true);
  });

  it("sessionEnded empties everything", async () => {
    registrationService.getMyRegistrations.mockResolvedValue(PAGE);
    const store = makeStore({ id: 4 });
    await store.dispatch(fetchMyRegistrations({ tab: "UPCOMING" }));

    store.dispatch({ type: "auth/sessionEnded", payload: "logout" });

    expect(selectTickets(store.getState())).toMatchObject({
      items: [],
      status: "idle",
    });
    expect(store.getState().registrations.mine).toEqual({});
  });
});

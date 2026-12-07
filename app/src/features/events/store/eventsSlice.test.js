import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeStore } from "../../../test/renderWithStore";
import * as eventService from "../services/eventService";
import {
  eventsInvalidated,
  fetchEvent,
  fetchEvents,
  seatsChanged,
  selectEventEntry,
  selectEventsList,
} from "./eventsSlice";

vi.mock("../services/eventService");

const EVENT = {
  id: 7,
  title: "Meetup",
  seatsTaken: 10,
  seatsLeft: 40,
  status: "PUBLISHED",
};

describe("eventsSlice", () => {
  beforeEach(() => vi.resetAllMocks());

  it("seatsChanged updates the cached details AND the card of the list, without a reload", async () => {
    eventService.getEvent.mockResolvedValue({ ...EVENT });
    eventService.getEvents.mockResolvedValue({
      items: [{ ...EVENT }, { ...EVENT, id: 8 }],
      page: 1,
      limit: 9,
      total: 2,
      totalPages: 1,
    });
    const store = makeStore(null); // a visitor: the list is public
    await store.dispatch(fetchEvent(7));
    await store.dispatch(fetchEvents({}));

    store.dispatch(
      seatsChanged({
        eventId: 7,
        seatsTaken: 11,
        seatsLeft: 39,
        status: "PUBLISHED",
      }),
    );

    expect(selectEventEntry(store.getState(), 7).event).toMatchObject({
      seatsTaken: 11,
      seatsLeft: 39,
    });
    const [first, second] = selectEventsList(store.getState()).items;
    expect(first).toMatchObject({ seatsLeft: 39 });
    expect(second).toMatchObject({ seatsLeft: 40 }); // another event: untouched
    expect(eventService.getEvent).toHaveBeenCalledTimes(1);
  });

  it("seatsChanged also carries a new status (the event was cancelled)", async () => {
    eventService.getEvent.mockResolvedValue({ ...EVENT });
    const store = makeStore(null);
    await store.dispatch(fetchEvent(7));
    store.dispatch(
      seatsChanged({
        eventId: 7,
        seatsTaken: 0,
        seatsLeft: 50,
        status: "CANCELLED",
      }),
    );
    expect(selectEventEntry(store.getState(), 7).event.status).toBe(
      "CANCELLED",
    );
  });

  it("fetchEvent: cached while fresh; eventsInvalidated forces a reload", async () => {
    eventService.getEvent.mockResolvedValue({ ...EVENT });
    const store = makeStore(null);
    await store.dispatch(fetchEvent(7));
    await store.dispatch(fetchEvent(7));
    expect(eventService.getEvent).toHaveBeenCalledTimes(1);

    store.dispatch(eventsInvalidated());
    await store.dispatch(fetchEvent(7));
    expect(eventService.getEvent).toHaveBeenCalledTimes(2);
  });

  it("a NOT_FOUND event keeps its error code (the page shows 'Event not found')", async () => {
    eventService.getEvent.mockRejectedValue(
      Object.assign(new Error("Event not found"), { code: "NOT_FOUND" }),
    );
    const store = makeStore(null);
    await store.dispatch(fetchEvent(7));
    expect(selectEventEntry(store.getState(), 7)).toMatchObject({
      status: "failed",
      errorCode: "NOT_FOUND",
      event: null,
    });
  });
});

import { useEffect } from "react";
import { useDispatch } from "react-redux";
import { onGraphqlWsReset } from "../../../shared/api/graphqlWsClient";
import { subscribeToEventSeats } from "../services/eventService";
import { seatsChanged } from "../store/eventsSlice";

/**
 * Keeps the seats of the given events live (subscription eventSeatsChanged):
 * every change updates the events cache (seatsChanged), so the seats card,
 * the registration box and the list cards show it without a reload.
 *
 *   useEventSeats([event.id]);           // the details page
 *   useEventSeats(items.map((e) => e.id)); // the cards on screen
 *
 * Works for visitors (the subscription is public). All the subscriptions share
 * one WebSocket; they stop on unmount and start again when the client is
 * recreated (login, logout, new token).
 * @param {number[]} eventIds the events shown on the page
 */
const useEventSeats = (eventIds) => {
  const dispatch = useDispatch();
  // a stable dependency: the same ids in the same order = the same subscriptions
  const key = eventIds.filter(Boolean).join(",");

  useEffect(() => {
    if (!key) return undefined;
    const ids = key.split(",").map(Number);
    let stops = [];

    /** (Re)subscribes to every event of the page. */
    const subscribe = () => {
      stops.forEach((stop) => stop());
      stops = ids.map((id) =>
        subscribeToEventSeats(id, (seats) => dispatch(seatsChanged(seats))),
      );
    };

    subscribe();
    const stopListening = onGraphqlWsReset(subscribe);

    return () => {
      stopListening();
      stops.forEach((stop) => stop());
    };
  }, [dispatch, key]);
};

export default useEventSeats;

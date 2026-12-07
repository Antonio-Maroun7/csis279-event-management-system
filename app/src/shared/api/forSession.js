import { getToken } from "./tokenStorage";

/**
 * Runs a request, and fails if the session changed before the answer arrived
 * (the user logged out, or another user logged in meanwhile): an answer meant
 * for the previous user must never land in the store.
 *
 * Example: forSession(() => eventService.getMyEvents(filters))
 *
 * @param {() => Promise<any>} request the service call
 * @returns {Promise<any>} its result
 * @throws {Error} "The session ended" when the token changed while waiting
 */
const forSession = async (request) => {
  const token = getToken();
  const result = await request();

  if (getToken() !== token) {
    throw new Error("The session ended");
  }

  return result;
};

export default forSession;

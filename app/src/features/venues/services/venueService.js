import graphqlFetch from "../../../shared/api/graphqlFetch";
import { compactFilter } from "../../../shared/utils/format";

// every operation returns the same fields, so the slice can swap a venue
// for the one the API sends back
const VENUE = `id name address city maxCapacity eventCount createdAt updatedAt`;

/**
 * query venues: sorted by city, then name.
 * @param {{ search?: string, city?: string }} [filter] search matches the
 *   name, address or city; city is exact (ignoring case)
 * @returns {Promise<Array<{ id: number, name: string, address: string, city: string,
 *   maxCapacity: number, eventCount: number, createdAt: string, updatedAt: string }>>}
 */
export const getVenues = async (filter = {}) => {
  const data = await graphqlFetch(
    `query Venues($filter: VenueFilterInput) {
      venues(filter: $filter) { ${VENUE} }
    }`,
    { filter: compactFilter(filter) },
  );
  return data.venues;
};

/**
 * query venueCities: every city that has a venue, sorted (for the city filter).
 * @returns {Promise<string[]>}
 */
export const getVenueCities = async () => {
  const data = await graphqlFetch(`query VenueCities { venueCities }`);
  return data.venueCities;
};

/**
 * mutation createVenue (needs venues:create).
 * @param {{ name: string, address: string, city: string, maxCapacity: number }} input
 * @returns {Promise<Object>} the new venue
 * @throws {ApiError} e.g. BAD_REQUEST / CONFLICT with the database's message
 */
export const createVenue = async (input) => {
  const data = await graphqlFetch(
    `mutation CreateVenue($input: VenueInput!) {
      createVenue(input: $input) { ${VENUE} }
    }`,
    { input },
  );
  return data.createVenue;
};

/**
 * mutation updateVenue (needs venues:update). All the fields are sent.
 * @param {number} id
 * @param {{ name: string, address: string, city: string, maxCapacity: number }} input
 * @returns {Promise<Object>} the updated venue
 * @throws {ApiError} e.g. when maxCapacity is lower than an event's capacity
 */
export const updateVenue = async (id, input) => {
  const data = await graphqlFetch(
    `mutation UpdateVenue($id: Int!, $input: VenueInput!) {
      updateVenue(id: $id, input: $input) { ${VENUE} }
    }`,
    { id, input },
  );
  return data.updateVenue;
};

/**
 * mutation deleteVenue (needs venues:delete).
 * @param {number} id
 * @returns {Promise<boolean>} true
 * @throws {ApiError} e.g. CONFLICT when events are held at the venue
 */
export const deleteVenue = async (id) => {
  const data = await graphqlFetch(
    `mutation DeleteVenue($id: Int!) { deleteVenue(id: $id) }`,
    { id },
  );
  return data.deleteVenue;
};

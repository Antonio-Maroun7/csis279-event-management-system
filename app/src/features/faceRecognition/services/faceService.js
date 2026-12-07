import graphqlFetch from "../../../shared/api/graphqlFetch";
import { ATTENDEE_FIELDS } from "../../registrations/services/registrationService";

// what the app shows about a face profile (the embedding never leaves the API)
const FACE_PROFILE_FIELDS =
  "model consentedAt createdAt updatedAt faceLoginEnabled faceLoginEnabledAt";

/**
 * query myFaceProfile: is face check-in on for the logged-in user?
 * @returns {Promise<{ model: string, consentedAt: string, createdAt: string,
 *   updatedAt: string, faceLoginEnabled: boolean, faceLoginEnabledAt: string|null }|null>}
 *   the profile, or null when face check-in is off
 */
export const getMyFaceProfile = async () => {
  const data = await graphqlFetch(
    `query MyFaceProfile { myFaceProfile { ${FACE_PROFILE_FIELDS} } }`,
  );
  return data.myFaceProfile;
};

/**
 * mutation enrollMyFace: turns face check-in on, or replaces the photo.
 * @param {string} image the photo as a data URL (canvas.toDataURL)
 * @param {boolean} consent must be true (the API refuses false)
 * @returns {Promise<Object>} the saved profile
 * @throws {ApiError} BAD_REQUEST ("No face found in the photo", "More than one
 *   face in the photo..."), TOO_MANY_REQUESTS, SERVICE_UNAVAILABLE
 */
export const enrollMyFace = async (image, consent) => {
  const data = await graphqlFetch(
    `mutation EnrollMyFace($input: EnrollFaceInput!) {
      enrollMyFace(input: $input) { ${FACE_PROFILE_FIELDS} }
    }`,
    { input: { image, consent } },
  );
  return data.enrollMyFace;
};

/**
 * mutation deleteMyFace: turns face check-in off and deletes the embedding.
 * @returns {Promise<boolean>} true
 * @throws {ApiError} NOT_FOUND when face check-in was not on
 */
export const deleteMyFace = async () => {
  const data = await graphqlFetch(`mutation DeleteMyFace { deleteMyFace }`);
  return data.deleteMyFace;
};

/**
 * mutation setFaceLogin: turns "sign in with face" on (the current password
 * is required) or off (no password).
 * @param {boolean} enabled on or off
 * @param {string} [password] the current password, to turn it on
 * @returns {Promise<Object>} the updated profile
 * @throws {ApiError} BAD_REQUEST ("Your password is not correct", "Your password
 *   is required..."), NOT_FOUND (no face enrolled), TOO_MANY_REQUESTS
 */
export const setFaceLogin = async (enabled, password) => {
  const data = await graphqlFetch(
    `mutation SetFaceLogin($input: SetFaceLoginInput!) {
      setFaceLogin(input: $input) { ${FACE_PROFILE_FIELDS} }
    }`,
    { input: { enabled, ...(password ? { password } : {}) } },
  );
  return data.setFaceLogin;
};

/**
 * mutation checkInByFace: the photo taken at the door of an event.
 * @param {number} eventId the event
 * @param {string} image the photo as a data URL
 * @returns {Promise<{ message: string, similarity: number, registration: Object }>}
 *   message is e.g. "Sara Haddad checked in", similarity 0-100
 * @throws {ApiError} NOT_FOUND (nobody matches) / CONFLICT (lookalikes,
 *   already checked in) / BAD_REQUEST (no face) / FORBIDDEN (not their event) /
 *   SERVICE_UNAVAILABLE (face service down: use the ticket code)
 */
export const checkInByFace = async (eventId, image) => {
  const data = await graphqlFetch(
    `mutation CheckInByFace($input: CheckInByFaceInput!) {
      checkInByFace(input: $input) {
        message similarity
        registration { ${ATTENDEE_FIELDS} }
      }
    }`,
    { input: { eventId, image } },
  );
  return data.checkInByFace;
};

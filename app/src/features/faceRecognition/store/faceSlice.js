import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import forSession from "../../../shared/api/forSession";
import { sessionEnded } from "../../auth/store/authSlice";
import * as faceService from "../services/faceService";

/**
 * Face check-in of the logged-in user.
 *
 * state.face = {
 *   profile: { model, consentedAt, createdAt, updatedAt, faceLoginEnabled,
 *              faceLoginEnabledAt } | null (off),
 *   status: "idle" | "loading" | "succeeded" | "failed" (loading the profile),
 *   error: the message of the last failed load,
 *   requestId: the load whose answer we are waiting for,
 *   saving: true while enroll / delete / setFaceLogin runs (buttons disabled)
 * }
 * The door check-in (organizer) is a mutation too, but its result belongs to
 * the door page; it is a thunk here so attendeesSlice can react to it.
 */
const initialState = {
  profile: null,
  status: "idle",
  error: null,
  requestId: null,
  saving: false,
};

/**
 * Loads the user's face profile. Skipped while it loads, and once loaded
 * (enroll / delete keep it up to date).
 * @returns {Function} a thunk resolving to the profile or null
 */
export const fetchMyFaceProfile = createAsyncThunk(
  "face/fetchMine",
  () => forSession(() => faceService.getMyFaceProfile()),
  {
    condition: (_arg, { getState }) => {
      const { auth, face } = getState();
      return (
        Boolean(auth.user) &&
        face.status !== "loading" &&
        face.status !== "succeeded"
      );
    },
  },
);

/**
 * Turns face check-in on (or replaces the photo).
 * @param {{ image: string, consent: boolean }} arg the photo (data URL) and the consent
 * @returns {Function} a thunk resolving to the new profile (use .unwrap() to
 *   catch "No face found in the photo"...)
 */
export const enrollMyFace = createAsyncThunk(
  "face/enroll",
  ({ image, consent }) =>
    forSession(() => faceService.enrollMyFace(image, consent)),
);

/**
 * Turns face check-in off and deletes the stored embedding.
 * @returns {Function} a thunk resolving to true
 */
export const deleteMyFace = createAsyncThunk("face/delete", () =>
  forSession(() => faceService.deleteMyFace()),
);

/**
 * Turns "sign in with face" on (with the current password) or off.
 * @param {{ enabled: boolean, password?: string }} arg
 * @returns {Function} a thunk resolving to the updated profile (use .unwrap()
 *   to catch "Your password is not correct"...)
 */
export const setFaceLogin = createAsyncThunk(
  "face/setFaceLogin",
  ({ enabled, password }) =>
    forSession(() => faceService.setFaceLogin(enabled, password)),
);

/**
 * Checks in the attendee whose face is in the photo (door page).
 * @param {{ eventId: number, image: string }} arg
 * @returns {Function} a thunk resolving to { message, similarity, registration }
 */
export const checkInByFace = createAsyncThunk(
  "face/checkIn",
  ({ eventId, image }) =>
    forSession(() => faceService.checkInByFace(eventId, image)),
);

const faceSlice = createSlice({
  name: "face",
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchMyFaceProfile.pending, (state, action) => {
        state.status = "loading";
        state.error = null;
        state.requestId = action.meta.requestId;
      })
      .addCase(fetchMyFaceProfile.fulfilled, (state, action) => {
        if (state.requestId !== action.meta.requestId) return;
        state.status = "succeeded";
        state.profile = action.payload;
      })
      .addCase(fetchMyFaceProfile.rejected, (state, action) => {
        if (state.requestId !== action.meta.requestId) return;
        state.status = "failed";
        state.error = action.error.message;
      })
      .addCase(enrollMyFace.pending, (state) => {
        state.saving = true;
      })
      .addCase(enrollMyFace.fulfilled, (state, action) => {
        state.saving = false;
        state.profile = action.payload;
        state.status = "succeeded";
      })
      .addCase(enrollMyFace.rejected, (state) => {
        state.saving = false;
      })
      .addCase(deleteMyFace.pending, (state) => {
        state.saving = true;
      })
      .addCase(deleteMyFace.fulfilled, (state) => {
        state.saving = false;
        state.profile = null;
        state.status = "succeeded";
      })
      .addCase(deleteMyFace.rejected, (state) => {
        state.saving = false;
      })
      .addCase(setFaceLogin.pending, (state) => {
        state.saving = true;
      })
      .addCase(setFaceLogin.fulfilled, (state, action) => {
        state.saving = false;
        state.profile = action.payload;
      })
      .addCase(setFaceLogin.rejected, (state) => {
        state.saving = false;
      })
      // the next user must never see this user's face status
      .addCase(sessionEnded, () => initialState);
  },
});

// ── Selectors ────────────────────────────────────────────────

/**
 * @param {Object} state the Redux state
 * @returns {Object|null} the face profile, null when face check-in is off
 */
export const selectFaceProfile = (state) => state.face.profile;

/**
 * @param {Object} state the Redux state
 * @returns {"idle"|"loading"|"succeeded"|"failed"} the status of the profile load
 */
export const selectFaceStatus = (state) => state.face.status;

/**
 * @param {Object} state the Redux state
 * @returns {string|null} the message of the last failed load
 */
export const selectFaceError = (state) => state.face.error;

/**
 * @param {Object} state the Redux state
 * @returns {boolean} true while enroll / delete runs
 */
export const selectFaceSaving = (state) => state.face.saving;

export default faceSlice.reducer;

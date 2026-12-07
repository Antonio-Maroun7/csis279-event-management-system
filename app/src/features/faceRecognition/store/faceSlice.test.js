import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeStore } from "../../../test/renderWithStore";
import * as faceService from "../services/faceService";
import {
  deleteMyFace,
  enrollMyFace,
  fetchMyFaceProfile,
  selectFaceProfile,
  selectFaceSaving,
  selectFaceStatus,
} from "./faceSlice";

vi.mock("../services/faceService");

const PROFILE = {
  model: "inceptionresnetv1-vggface2",
  consentedAt: "2026-12-07T10:00:00Z",
};

describe("faceSlice", () => {
  beforeEach(() => vi.resetAllMocks());

  it("fetchMyFaceProfile loads once (condition: skipped once loaded), and never for a visitor", async () => {
    faceService.getMyFaceProfile.mockResolvedValue(null);
    const store = makeStore({ id: 4 });
    await store.dispatch(fetchMyFaceProfile());
    await store.dispatch(fetchMyFaceProfile());
    expect(faceService.getMyFaceProfile).toHaveBeenCalledTimes(1);
    expect(selectFaceStatus(store.getState())).toBe("succeeded");

    await makeStore(null).dispatch(fetchMyFaceProfile());
    expect(faceService.getMyFaceProfile).toHaveBeenCalledTimes(1);
  });

  it("enrollMyFace saves the profile; saving is true while it runs", async () => {
    let release;
    faceService.enrollMyFace.mockImplementation(
      () => new Promise((resolve) => (release = resolve)),
    );
    const store = makeStore({ id: 4 });

    const running = store.dispatch(
      enrollMyFace({ image: "data:image/jpeg;base64,AA", consent: true }),
    );
    expect(selectFaceSaving(store.getState())).toBe(true);
    release(PROFILE);
    await running;

    expect(faceService.enrollMyFace).toHaveBeenCalledWith(
      "data:image/jpeg;base64,AA",
      true,
    );
    expect(selectFaceSaving(store.getState())).toBe(false);
    expect(selectFaceProfile(store.getState())).toEqual(PROFILE);
  });

  it("a refused photo keeps the server message for the Alert", async () => {
    faceService.enrollMyFace.mockRejectedValue(
      new Error("No face found in the photo"),
    );
    const store = makeStore({ id: 4 });
    const result = await store.dispatch(
      enrollMyFace({ image: "x", consent: true }),
    );
    expect(result.error.message).toBe("No face found in the photo");
    expect(selectFaceProfile(store.getState())).toBeNull();
  });

  it("deleteMyFace turns face check-in off; sessionEnded forgets everything", async () => {
    faceService.enrollMyFace.mockResolvedValue(PROFILE);
    faceService.deleteMyFace.mockResolvedValue(true);
    const store = makeStore({ id: 4 });
    await store.dispatch(enrollMyFace({ image: "x", consent: true }));

    await store.dispatch(deleteMyFace());
    expect(selectFaceProfile(store.getState())).toBeNull();

    await store.dispatch(enrollMyFace({ image: "x", consent: true }));
    store.dispatch({ type: "auth/sessionEnded", payload: "logout" });
    expect(selectFaceProfile(store.getState())).toBeNull();
    expect(selectFaceStatus(store.getState())).toBe("idle");
  });
});

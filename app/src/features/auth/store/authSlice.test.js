import { configureStore } from "@reduxjs/toolkit";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { reducer } from "../../../store";
import {
  getToken,
  isTokenRemembered,
  setToken,
} from "../../../shared/api/tokenStorage";
import * as authService from "../services/authServices";
import * as userService from "../../users/services/userService";
import {
  changePassword,
  login,
  loginWithFace,
  logout,
  selectUser,
  sessionEnded,
  startFaceLogin,
  verifyTwoFactor,
} from "./authSlice";

vi.mock("../services/authServices");
vi.mock("../../users/services/userService");

const USER = {
  id: 4,
  firstName: "Maya",
  lastName: "Khoury",
  roles: [{ id: 3, name: "attendee" }],
  permissions: ["registrations:create"],
};

/** @returns a store with every slice of the app */
const newStore = () => configureStore({ reducer });

describe("authSlice", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
    sessionStorage.clear();
  });

  it("login: saves the token and starts the session (with the main role)", async () => {
    authService.login.mockResolvedValue({
      requiresTwoFactor: false,
      token: "t1",
      user: USER,
    });
    const store = newStore();

    await expect(
      store.dispatch(login("a@x.com", "pw", false)),
    ).resolves.toEqual({
      requiresTwoFactor: false,
    });

    expect(selectUser(store.getState())).toMatchObject({
      id: 4,
      role: "attendee",
    });
    // remember = false: the token lives in sessionStorage only
    expect(getToken()).toBe("t1");
    expect(isTokenRemembered()).toBe(false);
  });

  it("login with 2FA: no session yet, the 2FA step is remembered", async () => {
    authService.login.mockResolvedValue({
      requiresTwoFactor: true,
      twoFactorToken: "2fa",
    });
    const store = newStore();

    await store.dispatch(login("a@x.com", "pw"));

    expect(selectUser(store.getState())).toBeNull();
    expect(store.getState().auth.pendingTwoFactor).toEqual({
      twoFactorToken: "2fa",
      remember: true,
    });
    expect(getToken()).toBeNull();
  });

  it("loginWithFace: sends the challenge and both photos, then ends exactly like login", async () => {
    authService.loginWithFace.mockResolvedValue({
      requiresTwoFactor: false,
      token: "face-token",
      user: USER,
    });
    const store = newStore();
    const input = {
      email: "a@x.com",
      challengeToken: "c1",
      frontImage: "data:image/jpeg;base64,AAA",
      turnedImage: "data:image/jpeg;base64,BBB",
    };

    await expect(store.dispatch(loginWithFace(input))).resolves.toEqual({
      requiresTwoFactor: false,
    });

    expect(authService.loginWithFace).toHaveBeenCalledWith(input);
    expect(selectUser(store.getState())).toMatchObject({ id: 4 });
    expect(getToken()).toBe("face-token");
    expect(isTokenRemembered()).toBe(true);
  });

  it("loginWithFace with 2FA: no session, the same 2FA step as the password login", async () => {
    authService.loginWithFace.mockResolvedValue({
      requiresTwoFactor: true,
      twoFactorToken: "2fa-face",
    });
    const store = newStore();

    await expect(
      store.dispatch(loginWithFace({ email: "a@x.com" }, false)),
    ).resolves.toEqual({ requiresTwoFactor: true });

    expect(selectUser(store.getState())).toBeNull();
    expect(store.getState().auth.pendingTwoFactor).toEqual({
      twoFactorToken: "2fa-face",
      remember: false,
    });
    expect(getToken()).toBeNull();
  });

  it("loginWithFace refused: the API's message reaches the form and nothing is saved", async () => {
    const refused = Object.assign(
      new Error("Face sign-in failed. Try again or use your password."),
      { code: "UNAUTHENTICATED" },
    );
    authService.loginWithFace.mockRejectedValue(refused);
    const store = newStore();

    await expect(
      store.dispatch(loginWithFace({ email: "a@x.com" })),
    ).rejects.toBe(refused);
    expect(selectUser(store.getState())).toBeNull();
    expect(getToken()).toBeNull();
  });

  it("startFaceLogin: returns the challenge, the store doesn't change", async () => {
    authService.faceLoginChallenge.mockResolvedValue({
      challengeToken: "c1",
      direction: "LEFT",
      expiresInSeconds: 120,
    });
    const store = newStore();
    const before = store.getState();

    await expect(store.dispatch(startFaceLogin())).resolves.toMatchObject({
      direction: "LEFT",
    });
    expect(store.getState()).toBe(before);
  });

  it("verifyTwoFactor: uses the pending token, starts the session, reports a backup code", async () => {
    authService.login.mockResolvedValue({
      requiresTwoFactor: true,
      twoFactorToken: "2fa",
    });
    authService.verifyTwoFactorLogin.mockResolvedValue({
      token: "t2",
      user: USER,
      usedBackupCode: true,
      backupCodesLeft: 9,
    });
    const store = newStore();
    await store.dispatch(login("a@x.com", "pw"));

    await expect(store.dispatch(verifyTwoFactor("123456"))).resolves.toEqual({
      usedBackupCode: true,
      backupCodesLeft: 9,
    });
    expect(authService.verifyTwoFactorLogin).toHaveBeenCalledWith(
      "2fa",
      "123456",
    );
    expect(selectUser(store.getState())).toMatchObject({ id: 4 });
    expect(store.getState().auth.pendingTwoFactor).toBeNull();
  });

  it("verifyTwoFactor without a pending login (page refreshed) fails clearly", async () => {
    await expect(
      newStore().dispatch(verifyTwoFactor("123456")),
    ).rejects.toThrow("Your sign-in session expired");
  });

  it("changePassword: keeps the 'remember me' storage and switches to the NEW token", async () => {
    setToken("old", true);
    userService.changeMyPassword.mockResolvedValue({
      token: "new",
      user: USER,
    });
    const store = newStore();

    await store.dispatch(
      changePassword({ currentPassword: "a", newPassword: "b" }),
    );

    expect(getToken()).toBe("new");
    expect(isTokenRemembered()).toBe(true);
    expect(selectUser(store.getState())).toMatchObject({ id: 4 });
  });

  it("logout: removes the token and empties every slice of the previous user", async () => {
    authService.login.mockResolvedValue({
      requiresTwoFactor: false,
      token: "t1",
      user: USER,
    });
    const store = newStore();
    await store.dispatch(login("a@x.com", "pw"));
    store.dispatch({
      type: "notifications/notificationReceived",
      payload: { id: 1, isRead: false },
    });
    expect(store.getState().notifications.unreadCount).toBe(1);

    store.dispatch(logout());

    expect(getToken()).toBeNull();
    expect(store.getState().auth.user).toBeNull();
    expect(store.getState().notifications.unreadCount).toBe(0);
    expect(store.getState().notifications.recent).toEqual([]);
    // the toast says why the session ended
    expect(store.getState().toasts).toEqual([
      expect.objectContaining({ message: "You signed out. See you soon!" }),
    ]);
  });

  it("sessionEnded('expired') shows the expired message", () => {
    const store = newStore();
    store.dispatch(sessionEnded("expired"));
    expect(store.getState().toasts[0].message).toBe(
      "Your session expired. Please sign in again.",
    );
  });
});

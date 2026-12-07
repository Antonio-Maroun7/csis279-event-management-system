import { useCallback, useMemo } from "react";
import { bindActionCreators } from "@reduxjs/toolkit";
import { useDispatch, useSelector } from "react-redux";
import {
  cancelTwoFactor,
  changePassword,
  login,
  loginWithFace,
  logout,
  refreshUser,
  register,
  selectAuthLoading,
  selectPendingTwoFactor,
  selectUser,
  startFaceLogin,
  updateUser,
  verifyTwoFactor,
} from "../store/authSlice";

/**
 * Gives any component the logged-in user and the auth actions, read from
 * the Redux store (state.auth). Same names as the old AuthProvider, so the
 * pages did not have to change:
 *
 *   const { user, can, login, logout } = useAuth();
 *   await login(email, password, remember);
 *   const { direction, challengeToken } = await startFaceLogin();
 *   await loginWithFace({ email, challengeToken, frontImage, turnedImage }, remember);
 *   can("events:create") && <Button>Create event</Button>
 *
 * @returns {{ user, loading, pendingTwoFactor, can, login, startFaceLogin,
 *   loginWithFace, verifyTwoFactor, cancelTwoFactor, register, logout,
 *   updateUser, refreshUser, changePassword }}
 */
const useAuth = () => {
  const dispatch = useDispatch();
  const user = useSelector(selectUser);
  const loading = useSelector(selectAuthLoading);
  const pendingTwoFactor = useSelector(selectPendingTwoFactor);

  // wraps each one in dispatch, so components can keep calling login(email, password)
  const actions = useMemo(
    () =>
      bindActionCreators(
        {
          login,
          startFaceLogin,
          loginWithFace,
          verifyTwoFactor,
          cancelTwoFactor,
          changePassword,
          register,
          logout,
          updateUser,
          refreshUser,
        },
        dispatch,
      ),
    [dispatch],
  );

  // only hides what the user can't do; the API checks every request itself
  const can = useCallback(
    (permission) => Boolean(user?.permissions?.includes(permission)),
    [user],
  );

  return { user, loading, pendingTwoFactor, can, ...actions };
};

export default useAuth;

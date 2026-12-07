import { configureStore } from "@reduxjs/toolkit";
import authReducer from "../features/auth/store/authSlice";
import toastsReducer from "../shared/store/toastsSlice";

/**
 * The Redux store. Each key becomes a key of the state:
 * state.auth, state.toasts... Later steps add one slice per feature
 * (events, registrations, notifications...).
 */
export const reducer = {
  auth: authReducer,
  toasts: toastsReducer,
};

const store = configureStore({ reducer });

export default store;

import { configureStore } from "@reduxjs/toolkit";
import authReducer from "../features/auth/store/authSlice";
import categoriesReducer from "../features/categories/store/categoriesSlice";
import eventsReducer from "../features/events/store/eventsSlice";
import managedEventsReducer from "../features/events/store/managedEventsSlice";
import attendeesReducer from "../features/registrations/store/attendeesSlice";
import registrationsReducer from "../features/registrations/store/registrationsSlice";
import notificationsReducer from "../features/notifications/store/notificationsSlice";
import venuesReducer from "../features/venues/store/venuesSlice";
import rolesReducer from "../features/roles/store/rolesSlice";
import usersReducer from "../features/users/store/usersSlice";
import faceReducer from "../features/faceRecognition/store/faceSlice";
import dashboardReducer from "../features/dashboard/store/dashboardSlice";
import toastsReducer from "../shared/store/toastsSlice";

/**
 * The Redux store. Each key becomes a key of the state:
 * state.auth, state.toasts... Later steps add one slice per feature
 * (events, registrations, notifications...).
 */
export const reducer = {
  auth: authReducer,
  categories: categoriesReducer,
  events: eventsReducer,
  managedEvents: managedEventsReducer,
  registrations: registrationsReducer,
  attendees: attendeesReducer,
  notifications: notificationsReducer,
  venues: venuesReducer,
  roles: rolesReducer,
  users: usersReducer,
  face: faceReducer,
  dashboard: dashboardReducer,
  toasts: toastsReducer,
};

/** The one Redux store of the app (main.jsx gives it to the Provider). */
const store = configureStore({ reducer });

export default store;

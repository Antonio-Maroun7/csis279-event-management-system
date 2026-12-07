import { configureStore } from "@reduxjs/toolkit";
import { render } from "@testing-library/react";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { reducer } from "../store";

/**
 * A fresh store with every slice of the app (the same reducers as
 * src/store/index.js), optionally with a logged-in user.
 * @param {Object} [user] the session user ({ id, permissions, roles... }), or null for a visitor
 * @returns {import("@reduxjs/toolkit").EnhancedStore}
 */
export const makeStore = (user = null) => {
  const store = configureStore({ reducer });
  if (user) {
    store.dispatch({ type: "auth/sessionStarted", payload: { roles: [], ...user } });
  } else {
    store.dispatch({ type: "auth/sessionEnded", payload: "test" });
  }
  return store;
};

/**
 * Renders a component inside the Redux store and a router.
 * @param {React.ReactElement} ui what to render
 * @param {{ store?: Object, user?: Object|null, route?: string }} [options]
 *   a store (else a new one with `user`), and the starting URL
 * @returns {Object} Testing Library's result plus the store
 */
export const renderWithStore = (ui, { store, user = null, route = "/" } = {}) => {
  const theStore = store ?? makeStore(user);
  return {
    store: theStore,
    ...render(
      <Provider store={theStore}>
        <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
      </Provider>,
    ),
  };
};

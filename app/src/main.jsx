import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import { BrowserRouter } from "react-router-dom";
import App from "./App.jsx";
import store from "./store";
import { restoreSession, sessionEnded } from "./features/auth/store/authSlice";
import {
  SESSION_EXPIRED_EVENT,
  TOKEN_KEY,
  getToken,
} from "./shared/api/tokenStorage";
import Toasts from "./shared/components/ui/Toasts";
import "./shared/styles/global.css";

// graphqlFetch fires this when the API refuses the saved token
window.addEventListener(SESSION_EXPIRED_EVENT, () =>
  store.dispatch(sessionEnded("expired")),
);
// another tab logged in, out or changed the password: this tab follows, so it
// never shows one user while sending another user's token
window.addEventListener("storage", (event) => {
  if (event.key !== null && event.key !== TOKEN_KEY) {
    return;
  }
  if (getToken()) {
    // clears every slice (they hold the previous user's data), then loads the new user
    store.dispatch(sessionEnded("switched"));
    store.dispatch(restoreSession());
  } else if (store.getState().auth.user) {
    store.dispatch(sessionEnded("logout"));
  }
});
// after a page refresh: check the saved token and load the user
store.dispatch(restoreSession());

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <Provider store={store}>
      <BrowserRouter>
        <App />
        <Toasts />
      </BrowserRouter>
    </Provider>
  </StrictMode>,
);

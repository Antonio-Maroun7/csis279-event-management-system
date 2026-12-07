import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import { BrowserRouter } from "react-router-dom";
import App from "./App.jsx";
import store from "./store";
import { restoreSession, sessionEnded } from "./features/auth/store/authSlice";
import { SESSION_EXPIRED_EVENT } from "./shared/api/tokenStorage";
import Toasts from "./shared/components/ui/Toasts";
import "./shared/styles/global.css";

// graphqlFetch fires this when the API refuses the saved token
window.addEventListener(SESSION_EXPIRED_EVENT, () =>
  store.dispatch(sessionEnded("expired")),
);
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

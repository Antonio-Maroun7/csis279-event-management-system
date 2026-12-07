import { useEffect } from "react";
import { useDispatch } from "react-redux";
import { getToken } from "../../../shared/api/tokenStorage";
import { onGraphqlWsReset } from "../../../shared/api/graphqlWsClient";
import { toastAdded } from "../../../shared/store/toastsSlice";
import useAuth from "../../auth/context/useAuth";
import { subscribeToNotifications } from "../services/notificationService";
import { TYPE_STYLES } from "../notificationFormat";
import { refreshAfterNotification } from "../store/refreshAfterNotification";
import { notificationReceived } from "../store/notificationsSlice";

/**
 * Listens to the live notifications of the logged-in user (GraphQL
 * subscription over WebSocket). Mount it ONCE, in the logged-in layout.
 *
 * Each notification is added to the store (bell, badge, /notifications page),
 * shown as a toast, and refreshes the data it changes (refreshAfterNotification).
 * The subscription stops when the layout unmounts (logout). When the token
 * changes (new password) the WebSocket client is recreated and this hook
 * subscribes again with the new token. If the WebSocket cannot connect, the
 * app keeps working: the bell still loads with normal queries.
 */
const useNotificationSubscription = () => {
  const dispatch = useDispatch();
  const { user } = useAuth();
  const userId = user?.id;

  useEffect(() => {
    if (!userId) return undefined;

    let unsubscribe = () => {};
    let active = true;

    const handleNotification = (notification) => {
      dispatch(notificationReceived(notification));
      dispatch(
        toastAdded(
          notification.message,
          TYPE_STYLES[notification.type]?.toast ?? "info",
        ),
      );
      dispatch(refreshAfterNotification(notification));
    };

    const connect = () => {
      unsubscribe();
      // no token = the user is logging out: nothing to listen to
      if (!active || !getToken()) {
        unsubscribe = () => {};
        return;
      }
      unsubscribe = subscribeToNotifications({
        onNotification: handleNotification,
        // the socket gave up (e.g. the token was refused): the bell keeps
        // working with queries, so there is nothing to show
        onError: () => {},
      });
    };

    connect();
    const stopListening = onGraphqlWsReset(connect);

    return () => {
      active = false;
      stopListening();
      unsubscribe();
    };
  }, [dispatch, userId]);
};

export default useNotificationSubscription;

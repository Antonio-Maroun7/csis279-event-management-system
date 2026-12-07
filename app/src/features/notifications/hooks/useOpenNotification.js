import { useCallback } from "react";
import { useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import { toastAdded } from "../../../shared/store/toastsSlice";
import { markNotificationRead } from "../store/notificationsSlice";

/**
 * What a click on a notification does: marks it as read, then opens its event.
 * The navigation does not wait for the answer: a failure to mark it only
 * shows a toast, the event page opens anyway.
 * @returns {(notification: { id: number, eventId: number }) => void}
 */
const useOpenNotification = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();

  return useCallback(
    (notification) => {
      dispatch(markNotificationRead(notification.id))
        .unwrap()
        .catch((error) =>
          dispatch(
            toastAdded(
              error.message || "Could not mark the notification as read.",
              "danger",
            ),
          ),
        );
      navigate(`/events/${notification.eventId}`);
    },
    [dispatch, navigate],
  );
};

export default useOpenNotification;

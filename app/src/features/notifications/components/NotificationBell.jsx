import { useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link } from "react-router-dom";
import Spinner from "../../../shared/components/ui/Spinner";
import { toastAdded } from "../../../shared/store/toastsSlice";
import useOpenNotification from "../hooks/useOpenNotification";
import {
  fetchRecentNotifications,
  fetchUnreadCount,
  markAllNotificationsRead,
  selectNotificationsListState,
  selectRecentError,
  selectRecentNotifications,
  selectRecentStatus,
  selectUnreadCount,
} from "../store/notificationsSlice";
import NotificationItem from "./NotificationItem";

/**
 * @param {number} count the unread notifications
 * @returns {string} what the badge shows: "7", or "99+" above 99
 */
const formatBadge = (count) => (count > 99 ? "99+" : String(count));

/**
 * The bell of the top bar: a badge with the unread count and a dropdown with
 * the 5 latest notifications. Clicking one marks it as read and opens its
 * event; "Mark all as read" and "See all" (the /notifications page) are in
 * the footer.
 *
 * Accessibility: a real button with aria-expanded, Escape closes the panel and
 * gives the focus back to the button, the focus moves into the panel when it
 * opens and the panel closes when the focus leaves it. A visually hidden
 * role="status" text announces the unread count when a live notification
 * arrives.
 *
 * @returns {JSX.Element}
 */
const NotificationBell = () => {
  const dispatch = useDispatch();
  const unreadCount = useSelector(selectUnreadCount);
  const recent = useSelector(selectRecentNotifications);
  const recentStatus = useSelector(selectRecentStatus);
  const recentError = useSelector(selectRecentError);
  const { markingAll } = useSelector(selectNotificationsListState);
  const openNotification = useOpenNotification();

  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const panelRef = useRef(null);

  // the badge is loaded once; after that live notifications keep it up to date
  useEffect(() => {
    dispatch(fetchUnreadCount());
  }, [dispatch]);

  // opening shows what is in the store right away and refreshes it
  useEffect(() => {
    if (open) {
      dispatch(fetchRecentNotifications());
      panelRef.current?.focus();
    }
  }, [open, dispatch]);

  // close when clicking outside
  useEffect(() => {
    if (!open) return undefined;
    const handleMouseDown = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleMouseDown);
    return () => document.removeEventListener("mousedown", handleMouseDown);
  }, [open]);

  /**
   * Escape closes the panel and puts the focus back on the bell button.
   * @param {React.KeyboardEvent} event
   */
  const handleKeyDown = (event) => {
    if (event.key === "Escape" && open) {
      setOpen(false);
      buttonRef.current?.focus();
    }
  };

  /**
   * Closes the panel when the focus moves to something outside the bell (Tab).
   * @param {React.FocusEvent} event
   */
  const handleBlur = (event) => {
    if (open && !rootRef.current?.contains(event.relatedTarget)) {
      setOpen(false);
    }
  };

  /**
   * @param {Object} notification the clicked one
   */
  const handleSelect = (notification) => {
    setOpen(false);
    openNotification(notification);
  };

  const handleMarkAll = async () => {
    try {
      await dispatch(markAllNotificationsRead()).unwrap();
      dispatch(toastAdded("All notifications marked as read.", "success"));
    } catch (error) {
      dispatch(
        toastAdded(
          error.message || "Could not mark the notifications as read.",
          "danger",
        ),
      );
    }
  };

  const unreadText =
    unreadCount === 0
      ? "No unread notifications"
      : `${unreadCount} unread notification${unreadCount === 1 ? "" : "s"}`;

  return (
    <div
      className="notif-bell"
      ref={rootRef}
      onKeyDown={handleKeyDown}
      onBlur={handleBlur}
    >
      <button
        type="button"
        ref={buttonRef}
        className="icon-btn"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls="notif-panel"
        aria-label={`Notifications, ${unreadText.toLowerCase()}`}
      >
        <svg
          viewBox="0 0 24 24"
          width="18"
          height="18"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
        {unreadCount > 0 && (
          <span className="notif-badge" aria-hidden="true">
            {formatBadge(unreadCount)}
          </span>
        )}
      </button>
      <span className="sr-only" role="status">
        {unreadText}
      </span>

      {open && (
        <div
          id="notif-panel"
          className="notif-panel"
          role="region"
          aria-label="Notifications"
          tabIndex={-1}
          ref={panelRef}
        >
          <div className="notif-head">
            <b>Notifications</b>
            <button
              type="button"
              className="notif-link-btn"
              onClick={handleMarkAll}
              disabled={markingAll || unreadCount === 0}
            >
              Mark all as read
            </button>
          </div>

          {recent.length > 0 ? (
            <ul className="notif-list">
              {recent.map((notification) => (
                <NotificationItem
                  key={notification.id}
                  notification={notification}
                  onSelect={handleSelect}
                />
              ))}
            </ul>
          ) : recentStatus === "loading" || recentStatus === "idle" ? (
            <Spinner label="Loading notifications..." />
          ) : recentStatus === "failed" ? (
            <p className="notif-empty" role="alert">
              {recentError || "Could not load your notifications."}
            </p>
          ) : (
            <p className="notif-empty">You have no notifications yet.</p>
          )}

          <Link
            to="/notifications"
            className="notif-all"
            onClick={() => setOpen(false)}
          >
            See all notifications
          </Link>
        </div>
      )}
    </div>
  );
};

export default NotificationBell;

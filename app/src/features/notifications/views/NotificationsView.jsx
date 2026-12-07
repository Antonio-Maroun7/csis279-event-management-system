import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useSearchParams } from "react-router-dom";
import Alert from "../../../shared/components/ui/Alert";
import Button from "../../../shared/components/ui/Button";
import EmptyState from "../../../shared/components/ui/EmptyState";
import PageHeader from "../../../shared/components/ui/PageHeader";
import Pagination from "../../../shared/components/ui/Pagination";
import Spinner from "../../../shared/components/ui/Spinner";
import { toastAdded } from "../../../shared/store/toastsSlice";
import NotificationItem from "../components/NotificationItem";
import useOpenNotification from "../hooks/useOpenNotification";
import {
  fetchNotifications,
  markAllNotificationsRead,
  PAGE_SIZE,
  selectNotifications,
  selectNotificationsListState,
  selectNotificationsPaging,
  selectUnreadCount,
} from "../store/notificationsSlice";

/**
 * /notifications: every notification of the user, newest first, with an
 * "Unread only" filter and pagination. The filter and the page live in the
 * URL (?unread=1&page=2), so a refresh or the back button keep them.
 * Clicking a notification marks it as read and opens its event.
 *
 * @returns {JSX.Element}
 */
const NotificationsView = () => {
  const dispatch = useDispatch();
  const [searchParams, setSearchParams] = useSearchParams();
  const unreadOnly = searchParams.get("unread") === "1";
  const page = Math.max(1, Number(searchParams.get("page")) || 1);

  const items = useSelector(selectNotifications);
  const paging = useSelector(selectNotificationsPaging);
  const unreadCount = useSelector(selectUnreadCount);
  const { status, error, markingAll } = useSelector(
    selectNotificationsListState,
  );
  const openNotification = useOpenNotification();

  useEffect(() => {
    dispatch(fetchNotifications({ unreadOnly, page, limit: PAGE_SIZE }));
  }, [dispatch, unreadOnly, page]);

  /**
   * @param {boolean} value show only the unread notifications
   */
  const handleUnreadOnlyChange = (value) => {
    setSearchParams(value ? { unread: "1" } : {});
  };

  /**
   * @param {number} nextPage
   */
  const handlePageChange = (nextPage) => {
    const next = new URLSearchParams(searchParams);
    if (nextPage > 1) next.set("page", String(nextPage));
    else next.delete("page");
    setSearchParams(next);
  };

  const handleMarkAll = async () => {
    try {
      await dispatch(markAllNotificationsRead()).unwrap();
      dispatch(toastAdded("All notifications marked as read.", "success"));
    } catch (err) {
      dispatch(
        toastAdded(
          err.message || "Could not mark the notifications as read.",
          "danger",
        ),
      );
    }
  };

  const loading = status === "idle" || (status === "loading" && !items.length);

  return (
    <>
      <PageHeader
        eyebrow="ACTIVITY"
        title="Notifications"
        subtitle="Updates about your events, tickets and check-ins."
        actions={
          <Button
            variant="secondary"
            onClick={handleMarkAll}
            loading={markingAll}
            disabled={unreadCount === 0}
          >
            Mark all as read
          </Button>
        }
      />

      <div className="toolbar mb-3">
        <label className="checkbox">
          <input
            type="checkbox"
            checked={unreadOnly}
            onChange={(event) => handleUnreadOnlyChange(event.target.checked)}
          />
          Unread only
        </label>
        <span className="small" role="status">
          {unreadCount} unread
        </span>
      </div>

      {status === "failed" && (
        <Alert variant="danger" className="mb-3">
          {error}
        </Alert>
      )}

      {loading ? (
        <div className="card">
          <Spinner label="Loading notifications..." />
        </div>
      ) : items.length === 0 ? (
        <div className="card">
          <EmptyState
            icon="◎"
            title={unreadOnly ? "No unread notifications" : "Nothing here yet"}
            text={
              unreadOnly
                ? "You are all caught up."
                : "Notifications about your events and tickets will appear here."
            }
          />
        </div>
      ) : (
        <>
          <div
            className="card notif-page-list"
            aria-busy={status === "loading"}
          >
            <ul className="notif-list">
              {items.map((notification) => (
                <NotificationItem
                  key={notification.id}
                  notification={notification}
                  onSelect={openNotification}
                />
              ))}
            </ul>
          </div>
          <Pagination
            page={paging.page}
            totalPages={paging.totalPages}
            total={paging.total}
            onPageChange={handlePageChange}
          />
        </>
      )}
    </>
  );
};

export default NotificationsView;

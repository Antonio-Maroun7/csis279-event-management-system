import { formatDateTime } from "../../../shared/utils/format";
import { formatRelativeTime, TYPE_STYLES } from "../notificationFormat";

/**
 * One notification row, used by the bell dropdown and the /notifications page:
 * icon per type, message, event title, relative time and an unread dot.
 * The whole row is a button, so it works with the keyboard.
 *
 * @param {Object} props
 * @param {{ id: number, eventTitle: string, type: string, message: string,
 *   isRead: boolean, createdAt: string }} props.notification
 * @param {(notification: Object) => void} props.onSelect called on click / Enter
 * @returns {JSX.Element}
 */
const NotificationItem = ({ notification, onSelect }) => {
  const { type, message, eventTitle, isRead, createdAt } = notification;
  const style = TYPE_STYLES[type] ?? TYPE_STYLES.UPDATED;

  return (
    <li>
      <button
        type="button"
        className={`notif-item${isRead ? "" : " is-unread"}`}
        onClick={() => onSelect(notification)}
      >
        <span className={`notif-icon notif-${style.tone}`} aria-hidden="true">
          {style.icon}
        </span>
        <span className="notif-body">
          <span className="notif-message">{message}</span>
          <span className="notif-meta">
            {eventTitle} ·{" "}
            <time dateTime={createdAt} title={formatDateTime(createdAt)}>
              {formatRelativeTime(createdAt)}
            </time>
          </span>
        </span>
        {!isRead && (
          <>
            <span className="notif-dot" aria-hidden="true" />
            <span className="sr-only">Unread</span>
          </>
        )}
      </button>
    </li>
  );
};

export default NotificationItem;

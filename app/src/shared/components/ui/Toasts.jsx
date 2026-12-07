import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { selectToasts, toastDismissed } from "../../store/toastsSlice";

// how long a toast stays on screen
const TOAST_DURATION_MS = 4500;

/**
 * One toast: closes itself after a few seconds, or with the × button.
 * @param {{ toast: { id: string, message: string, variant: string } }} props
 */
const ToastItem = ({ toast }) => {
  const dispatch = useDispatch();

  useEffect(() => {
    const timer = setTimeout(
      () => dispatch(toastDismissed(toast.id)),
      TOAST_DURATION_MS,
    );
    return () => clearTimeout(timer);
  }, [dispatch, toast.id]);

  return (
    <div
      className={`notice notice-${toast.variant} alert toast`}
      role={toast.variant === "danger" ? "alert" : "status"}
    >
      <span>{toast.message}</span>
      <button
        type="button"
        className="alert-close"
        onClick={() => dispatch(toastDismissed(toast.id))}
        aria-label="Close"
      >
        ×
      </button>
    </div>
  );
};

/**
 * The stack of toasts at the bottom right, read from state.toasts.
 * Rendered once, in main.jsx. Any component shows one with:
 *   dispatch(toastAdded("Event published"))            // green
 *   dispatch(toastAdded("Could not save", "danger"))   // red
 */
const Toasts = () => {
  const toasts = useSelector(selectToasts);

  return (
    <div className="toast-stack" aria-live="polite">
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} />
      ))}
    </div>
  );
};

export default Toasts;

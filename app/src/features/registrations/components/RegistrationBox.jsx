import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useLocation } from "react-router-dom";
import useAuth from "../../auth/context/useAuth";
import Alert from "../../../shared/components/ui/Alert";
import Badge from "../../../shared/components/ui/Badge";
import Button from "../../../shared/components/ui/Button";
import ConfirmModal from "../../../shared/components/ui/ConfirmModal";
import Spinner from "../../../shared/components/ui/Spinner";
import { toastAdded } from "../../../shared/store/toastsSlice";
import { formatDateTime } from "../../../shared/utils/format";
import { isOpenForRegistration } from "../../events/eventFormat";
import TicketQr from "./TicketQr";
import {
  cancelRegistration,
  fetchMyRegistration,
  registerForEvent,
  selectMyRegistration,
} from "../store/registrationsSlice";

/**
 * The registration box of Event Details:
 * - visitor (not logged in): "Sign in to register", which comes back here
 *   after login / register / 2FA
 * For users with registrations:create:
 * - not registered: "Register" while the event is open and has seats left
 * - registered: "You're registered" with the ticket code and "Cancel registration"
 * The API's CONFLICT messages ("This event is sold out", "Registration is
 * closed...", "You are already registered...") are shown inside the box; the
 * event's seats refresh by themselves (the slice invalidates the events).
 * @param {Object} props
 * @param {Object} props.event the event shown on the page (camelCase)
 * @returns {JSX.Element|null} null when a logged-in user can't register
 */
const RegistrationBox = ({ event }) => {
  const dispatch = useDispatch();
  const { user, can } = useAuth();
  const location = useLocation();
  const canRegister = can("registrations:create");
  const entry = useSelector((state) => selectMyRegistration(state, event.id));

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showCancel, setShowCancel] = useState(false);

  // `entry.stale` reloads the registration after a refused register / cancel
  useEffect(() => {
    if (canRegister) {
      dispatch(fetchMyRegistration(event.id));
    }
  }, [dispatch, canRegister, event.id, entry?.stale]);

  const open = isOpenForRegistration(event);

  // a visitor: nothing that needs a token runs, they are invited to sign in
  if (!user) {
    return (
      <div className="mt-3">
        {open && event.seatsLeft === 0 ? (
          <Button full disabled>
            Sold out
          </Button>
        ) : open ? (
          <Button full to="/login" state={{ from: location }}>
            Sign in to register
          </Button>
        ) : (
          <div className="small">Registration is closed for this event.</div>
        )}
      </div>
    );
  }

  if (!canRegister) {
    return null;
  }

  const registration = entry?.registration;

  /**
   * Takes a seat and toasts the result, or shows the API's message.
   * @returns {Promise<void>}
   */
  const handleRegister = async () => {
    setError("");
    setBusy(true);
    try {
      await dispatch(registerForEvent(event.id)).unwrap();
      dispatch(toastAdded(`You're registered for "${event.title}".`));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  /**
   * Gives the seat back after the confirmation.
   * @returns {Promise<void>}
   */
  const handleCancel = async () => {
    setError("");
    setBusy(true);
    try {
      await dispatch(
        cancelRegistration({ id: registration.id, eventId: event.id }),
      ).unwrap();
      dispatch(toastAdded("Your registration was cancelled.", "info"));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
      setShowCancel(false);
    }
  };

  if (!entry || (entry.status === "loading" && !registration)) {
    return <Spinner label="Checking your registration..." />;
  }

  return (
    <div className="mt-3">
      <Alert variant="danger" onClose={() => setError("")} className="mb-3">
        {error || (entry.status === "failed" ? entry.error : "")}
      </Alert>

      {registration ? (
        <>
          <div className="notice notice-success">
            ✓ You&apos;re registered for this event.
          </div>
          <div className="ticket-code-box mt-3">
            <div className="small">Your ticket code</div>
            <div className="ticket-code">{registration.ticket.code}</div>
            <TicketQr code={registration.ticket.code} event={event} />
            {registration.ticket.checkedInAt && (
              <Badge color="green">
                Checked in · {formatDateTime(registration.ticket.checkedInAt)}
              </Badge>
            )}
          </div>
          {open && !registration.ticket.checkedInAt && (
            <Button
              variant="danger"
              full
              className="mt-3"
              disabled={busy}
              onClick={() => setShowCancel(true)}
            >
              Cancel registration
            </Button>
          )}
        </>
      ) : open ? (
        <Button
          full
          loading={busy}
          disabled={event.seatsLeft === 0}
          onClick={handleRegister}
        >
          {event.seatsLeft === 0 ? "Sold out" : "Register now"}
        </Button>
      ) : (
        <div className="small">Registration is closed for this event.</div>
      )}

      <ConfirmModal
        show={showCancel}
        title="Cancel your registration?"
        message={`Your seat at "${event.title}" will be given back and your ticket will stop working.`}
        confirmLabel="Cancel registration"
        cancelLabel="Keep my seat"
        loading={busy}
        onConfirm={handleCancel}
        onCancel={() => setShowCancel(false)}
      />
    </div>
  );
};

export default RegistrationBox;

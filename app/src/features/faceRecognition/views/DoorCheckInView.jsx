import { useCallback, useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useParams } from "react-router-dom";
import Button from "../../../shared/components/ui/Button";
import CameraView from "../../../shared/components/ui/CameraView";
import EmptyState from "../../../shared/components/ui/EmptyState";
import PageHeader from "../../../shared/components/ui/PageHeader";
import StatCard from "../../../shared/components/ui/StatCard";
import useCamera from "../../../shared/hooks/useCamera";
import useQrScanner from "../../../shared/hooks/useQrScanner";
import { formatDateTime } from "../../../shared/utils/format";
import { fetchEvent, selectEventEntry } from "../../events/store/eventsSlice";
import CheckInBox from "../../registrations/components/CheckInBox";
import {
  checkInTicket,
  fetchAttendees,
  selectAttendees,
} from "../../registrations/store/attendeesSlice";
import RecentCheckIns from "../components/RecentCheckIns";
import ScanResultCard from "../components/ScanResultCard";
import { describeScan } from "../scanResult";
import { checkInByFace } from "../store/faceSlice";

// the last check-ins kept in the list
const RECENT_LIMIT = 10;

// what a ticket code looks like (anything else in a QR code is not a ticket)
const TICKET_CODE = /^EVT-[A-Z0-9]{7}$/;

// the two ways the camera recognises an attendee
const MODES = [
  { value: "face", label: "Face" },
  { value: "qr", label: "QR code" },
];

/**
 * Door check-in (/organizer/events/:id/check-in, events:create; the API also
 * checks the event belongs to the user): a live camera in two modes, "Face"
 * (button "Scan face") and "QR code" (the ticket's QR code is read
 * continuously), a result card after each scan, the "Check in by ticket code"
 * fallback and the last check-ins of this session. The numbers at the top reload after every
 * check-in.
 * @returns {JSX.Element}
 */
const DoorCheckInView = () => {
  const { id } = useParams();
  const dispatch = useDispatch();
  const validId = /^\d+$/.test(id);
  const eventId = Number(id);

  const event = useSelector((state) => selectEventEntry(state, eventId))?.event;
  const attendees = useSelector(selectAttendees);
  const camera = useCamera({ facingMode: "user" });
  const { start } = camera;

  const [mode, setMode] = useState("face");
  const [scanning, setScanning] = useState(false);
  const [scan, setScan] = useState(null);
  const [recent, setRecent] = useState([]);
  const idRef = useRef(0);
  // tickets checked in from this page: their QR code, still in front of the
  // camera, must not turn the green result into "already checked in"
  const checkedCodesRef = useRef(new Set());

  useEffect(() => {
    if (validId) {
      dispatch(fetchEvent(eventId));
    }
  }, [dispatch, validId, eventId]);

  // only the numbers are needed here: one attendee per page is enough.
  // `attendees.stale` reloads them after every check-in
  useEffect(() => {
    if (validId) {
      dispatch(fetchAttendees({ eventId, filter: { page: 1, limit: 1 } }));
    }
  }, [dispatch, validId, eventId, attendees.stale]);

  useEffect(() => {
    if (validId) {
      start();
    }
  }, [validId, start]);

  /**
   * Adds a successful check-in on top of the "Last check-ins" list.
   * @param {{ registration: { firstName: string, lastName: string } }} result the API's answer
   * @param {"face"|"qr"|"code"} method how the attendee was recognised
   */
  const remember = useCallback((result, method) => {
    idRef.current += 1;
    const { firstName, lastName } = result.registration;
    setRecent((items) =>
      [
        {
          id: String(idRef.current),
          name: `${firstName} ${lastName}`,
          at: new Date().toISOString(),
          method,
        },
        ...items,
      ].slice(0, RECENT_LIMIT),
    );
  }, []);

  /** Takes a photo and asks the API who it is (one request at a time). */
  const handleScanFace = async () => {
    if (scanning) return;
    const image = camera.capture();
    if (!image) {
      setScan({
        tone: "danger",
        title: "The camera is not ready",
        detail: "Allow the camera, or use the ticket code below.",
      });
      return;
    }
    setScanning(true);
    setScan(null);
    try {
      const result = await dispatch(checkInByFace({ eventId, image })).unwrap();
      setScan(describeScan(result, null));
      remember(result, "face");
    } catch (error) {
      setScan(describeScan(null, error));
    } finally {
      setScanning(false);
    }
  };

  /**
   * A QR code was read: if it holds a ticket code, check it in (one request
   * at a time; useQrScanner already ignores the same code for 3 seconds, and
   * a code checked in from this page is not sent again).
   * @param {string} text the text of the QR code
   * @returns {Promise<void>}
   */
  const handleQrCode = async (text) => {
    const ticketCode = text.trim().toUpperCase();
    if (!TICKET_CODE.test(ticketCode)) {
      setScan({
        tone: "danger",
        title: "This QR code is not an EventFlow ticket",
        detail: "Ask for the ticket in the EventFlow app.",
      });
      return;
    }
    if (checkedCodesRef.current.has(ticketCode)) return;
    setScanning(true);
    try {
      const result = await dispatch(
        checkInTicket({ eventId, ticketCode }),
      ).unwrap();
      checkedCodesRef.current.add(ticketCode);
      setScan(describeScan(result, null));
      remember(result, "qr");
    } catch (error) {
      setScan(describeScan(null, error));
    } finally {
      setScanning(false);
    }
  };

  useQrScanner(camera.videoRef, {
    active: mode === "qr" && camera.ready && !scanning,
    onCode: handleQrCode,
  });

  /**
   * The ticket-code fallback (CheckInBox shows the refusals itself).
   * @param {string} ticketCode trimmed and uppercased by CheckInBox
   * @returns {Promise<void>}
   * @throws the API's error, for CheckInBox
   */
  const handleCode = async (ticketCode) => {
    const result = await dispatch(
      checkInTicket({ eventId, ticketCode }),
    ).unwrap();
    setScan(describeScan(result, null));
    remember(result, "code");
  };

  // the slice may still hold another event's data for one render
  const current = attendees.eventId === eventId;
  const forbidden =
    current &&
    attendees.status === "failed" &&
    ["FORBIDDEN", "NOT_FOUND"].includes(attendees.errorCode);

  if (!validId || forbidden) {
    const notYours = forbidden && attendees.errorCode === "FORBIDDEN";
    return (
      <div className="card">
        <EmptyState
          icon="✕"
          title={notYours ? "Not your event" : "Event not found"}
          text={
            notYours
              ? "You can only check in the attendees of your own events."
              : "This event does not exist."
          }
          action={<Button to="/organizer/dashboard">Back to dashboard</Button>}
        />
      </div>
    );
  }

  const stats = current ? attendees.stats : null;

  return (
    <>
      <Link to={`/organizer/events/${eventId}/attendees`} className="back-link">
        ← Attendees
      </Link>

      <PageHeader
        eyebrow="DOOR CHECK-IN"
        title={event ? event.title : "Door check-in"}
        subtitle={
          event
            ? `${formatDateTime(event.startTime)} · ${event.venue?.name ?? ""}`
            : undefined
        }
      />

      <div className="grid grid-3">
        <StatCard
          label="Registered"
          value={stats ? `${stats.registered} / ${stats.capacity}` : "—"}
          icon="◎"
          hint="Confirmed seats"
        />
        <StatCard
          label="Checked in"
          value={stats ? stats.checkedIn : "—"}
          icon="✓"
          hint={
            stats
              ? `${stats.registered - stats.checkedIn} still to arrive`
              : undefined
          }
        />
        <StatCard
          label="Check-in rate"
          value={stats ? `${stats.checkInRate}%` : "—"}
          icon="%"
          hint="Checked in / registered"
        />
      </div>

      <div className="door-layout mt-4">
        <section className="card card-pad">
          <div className="door-head">
            <div
              className="door-modes"
              role="group"
              aria-label="How to recognise the attendee"
            >
              {MODES.map((item) => (
                <Button
                  key={item.value}
                  size="sm"
                  variant={mode === item.value ? "primary" : "ghost"}
                  aria-pressed={mode === item.value}
                  onClick={() => {
                    setMode(item.value);
                    setScan(null);
                  }}
                >
                  {item.label}
                </Button>
              ))}
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={camera.switchCamera}
              disabled={!camera.ready}
            >
              Switch camera
            </Button>
          </div>
          <CameraView
            {...camera}
            showGuide={mode === "face"}
            label={
              mode === "face"
                ? "Door camera: the attendee looks at the camera"
                : "Door camera: hold the ticket's QR code in front of it"
            }
          >
            {mode === "qr" && camera.ready && (
              <div className="qr-frame" aria-hidden="true" />
            )}
          </CameraView>
          {mode === "face" ? (
            <Button
              full
              className="mt-3 door-scan"
              onClick={handleScanFace}
              loading={scanning}
              disabled={!camera.ready || scanning}
            >
              {scanning ? "Recognising..." : "Scan face"}
            </Button>
          ) : (
            <p className="subtitle mt-3" role="status">
              {scanning
                ? "Checking the ticket..."
                : "Hold the QR code of the ticket in front of the camera."}
            </p>
          )}
          <div className="mt-3">
            <ScanResultCard scan={scan} />
          </div>
        </section>

        <div className="door-side">
          <CheckInBox onCheckIn={handleCode} busy={attendees.checkingIn} />
          <RecentCheckIns items={recent} />
        </div>
      </div>
    </>
  );
};

export default DoorCheckInView;

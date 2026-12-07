import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link } from "react-router-dom";
import Alert from "../../../shared/components/ui/Alert";
import Button from "../../../shared/components/ui/Button";
import CameraView from "../../../shared/components/ui/CameraView";
import ConfirmModal from "../../../shared/components/ui/ConfirmModal";
import EmptyState from "../../../shared/components/ui/EmptyState";
import PageHeader from "../../../shared/components/ui/PageHeader";
import Spinner from "../../../shared/components/ui/Spinner";
import useCamera from "../../../shared/hooks/useCamera";
import { toastAdded } from "../../../shared/store/toastsSlice";
import { formatDateTime } from "../../../shared/utils/format";
import {
  deleteMyFace,
  enrollMyFace,
  fetchMyFaceProfile,
  selectFaceError,
  selectFaceProfile,
  selectFaceSaving,
  selectFaceStatus,
} from "../store/faceSlice";

/**
 * The camera step: live camera → "Take photo" → preview → consent +
 * "Use this photo" / "Retake". The camera runs only while this is shown.
 * @param {Object} props
 * @param {boolean} props.replacing true when a photo is already enrolled
 * @param {boolean} props.saving true while the photo is being sent
 * @param {(image: string, consent: boolean) => Promise<void>} props.onSubmit
 *   sends the photo; throws the API's message
 * @param {() => void} [props.onCancel] closes the step (only when replacing)
 * @returns {JSX.Element}
 */
const CaptureStep = ({ replacing, saving, onSubmit, onCancel }) => {
  const camera = useCamera({ facingMode: "user" });
  const { start, stop } = camera;
  const [photo, setPhoto] = useState(null);
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState("");

  // the camera runs while there is no photo to preview
  useEffect(() => {
    if (!photo) {
      start();
    } else {
      stop();
    }
  }, [photo, start, stop]);

  /** Keeps the current frame as the preview. */
  const takePhoto = () => {
    setError("");
    const image = camera.capture();
    if (!image) {
      setError("The camera is not ready yet");
      return;
    }
    setPhoto(image);
  };

  /**
   * Sends the photo; on error the message stays above the preview.
   * @param {Event} event the form submit
   * @returns {Promise<void>}
   */
  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!consent) {
      setError("Please agree to the use of your face for check-in");
      return;
    }
    setError("");
    try {
      await onSubmit(photo, consent);
    } catch (err) {
      setError(err.message);
      setPhoto(null); // back to the camera for another try
    }
  };

  return (
    <form className="card card-pad" onSubmit={handleSubmit} noValidate>
      <h3 className="card-title">
        {replacing ? "Take a new photo" : "Take a photo of your face"}
      </h3>
      <p className="subtitle mb-3">
        Face the camera in good light, alone, without sunglasses or a mask.
      </p>

      <div role="alert">
        <Alert variant="danger" onClose={() => setError("")} className="mb-3">
          {error}
        </Alert>
      </div>

      {photo ? (
        <div className="camera">
          <div className="camera-frame">
            <img
              src={photo}
              alt="The photo you just took"
              className="camera-video"
            />
          </div>
        </div>
      ) : (
        <CameraView {...camera} label="Camera: put your face in the oval" />
      )}

      <label className="checkbox mt-3">
        <input
          type="checkbox"
          checked={consent}
          onChange={(event) => setConsent(event.target.checked)}
        />
        I agree that EventFlow stores numbers computed from my face to check me
        in at events. I can delete them at any time.
      </label>

      <div className="face-actions mt-3">
        {photo ? (
          <>
            <Button type="submit" loading={saving} disabled={!consent}>
              Use this photo
            </Button>
            <Button
              variant="secondary"
              onClick={() => setPhoto(null)}
              disabled={saving}
            >
              Retake
            </Button>
          </>
        ) : (
          <Button onClick={takePhoto} disabled={!camera.ready}>
            Take photo
          </Button>
        )}
        {onCancel && (
          <Button variant="ghost" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
};

/**
 * /face-check-in (any logged-in user): turn face check-in on, replace the
 * photo or delete the stored face data. Explains what is stored.
 * @returns {JSX.Element}
 */
const FaceEnrollmentView = () => {
  const dispatch = useDispatch();
  const profile = useSelector(selectFaceProfile);
  const status = useSelector(selectFaceStatus);
  const loadError = useSelector(selectFaceError);
  const saving = useSelector(selectFaceSaving);
  const [replacing, setReplacing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    dispatch(fetchMyFaceProfile());
  }, [dispatch]);

  /**
   * Enrolls the photo and toasts the result (throws the API's message).
   * @param {string} image the photo (data URL)
   * @param {boolean} consent the checkbox
   * @returns {Promise<void>}
   */
  const handleEnroll = async (image, consent) => {
    await dispatch(enrollMyFace({ image, consent })).unwrap();
    setReplacing(false);
    dispatch(
      toastAdded(
        replacing ? "Your photo was replaced." : "Face check-in is on.",
        "success",
      ),
    );
  };

  /** Deletes the face data after the confirmation. */
  const handleDelete = async () => {
    setError("");
    try {
      await dispatch(deleteMyFace()).unwrap();
      dispatch(toastAdded("Your face data was deleted.", "success"));
    } catch (err) {
      setError(err.message);
    } finally {
      setConfirmDelete(false);
    }
  };

  const loading = status === "idle" || status === "loading";

  return (
    <div className="page-narrow">
      <Link to="/security" className="back-link">
        ← Security settings
      </Link>
      <PageHeader
        eyebrow="ACCOUNT"
        title="Face check-in"
        subtitle="Walk into events by showing your face at the door."
      />

      <section className="card card-pad mb-4">
        <h3 className="card-title">What is stored, and what is not</h3>
        <ul className="steps">
          <li>
            Your photo is turned into <b>512 numbers computed from your face</b>
            . Only these numbers are stored, never the photo.
          </li>
          <li>
            It is optional: your ticket code (or its QR code) always works.
          </li>
          <li>
            The door camera only compares you with the attendees of that event.
          </li>
          <li>You can delete your face data at any time, here.</li>
          <li>
            To sign in with your face too, turn it on in Security settings
            (replacing or deleting your face turns it off).
          </li>
        </ul>
      </section>

      <Alert variant="danger" onClose={() => setError("")} className="mb-3">
        {error}
      </Alert>

      {loading ? (
        <div className="card">
          <Spinner label="Loading your face check-in..." />
        </div>
      ) : status === "failed" ? (
        <div className="card">
          <EmptyState
            icon="!"
            title="Could not load your face check-in"
            text={loadError}
            action={
              <Button onClick={() => dispatch(fetchMyFaceProfile())}>
                Try again
              </Button>
            }
          />
        </div>
      ) : profile && !replacing ? (
        <section className="card card-pad">
          <div className="notice notice-success" role="status">
            ✓ Face check-in is on since {formatDateTime(profile.consentedAt)}.
          </div>
          <p className="subtitle mt-3">
            Last photo: {formatDateTime(profile.updatedAt)}.
          </p>
          <div className="face-actions mt-3">
            <Button variant="secondary" onClick={() => setReplacing(true)}>
              Replace my photo
            </Button>
            <Button
              variant="danger"
              onClick={() => setConfirmDelete(true)}
              disabled={saving}
            >
              Delete my face data
            </Button>
          </div>
        </section>
      ) : (
        <CaptureStep
          replacing={Boolean(profile)}
          saving={saving}
          onSubmit={handleEnroll}
          onCancel={profile ? () => setReplacing(false) : undefined}
        />
      )}

      <ConfirmModal
        show={confirmDelete}
        title="Delete your face data?"
        message="Face check-in turns off and the numbers computed from your face are deleted. Your tickets keep working."
        confirmLabel="Delete my face data"
        loading={saving}
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
};

export default FaceEnrollmentView;

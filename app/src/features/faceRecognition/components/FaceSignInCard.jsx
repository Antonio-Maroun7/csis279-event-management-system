import { useState } from "react";
import Alert from "../../../shared/components/ui/Alert";
import Button from "../../../shared/components/ui/Button";
import FormField from "../../../shared/components/ui/FormField";
import Modal from "../../../shared/components/ui/Modal";
import { formatDate } from "../../../shared/utils/format";

/**
 * The password form inside the dialog. It is only mounted while the dialog
 * is open, so it starts empty every time.
 * @param {Object} props
 * @param {(password: string) => Promise<void>} props.onSubmit turns it on; throws the API's message
 * @param {() => void} props.onCancel closes the dialog
 * @returns {JSX.Element}
 */
const PasswordForm = ({ onSubmit, onCancel }) => {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  /**
   * @param {React.FormEvent} event the form submit
   * @returns {Promise<void>}
   */
  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!password) {
      setError("Enter your password.");
      return;
    }
    try {
      setSubmitting(true);
      setError("");
      await onSubmit(password);
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate>
      <FormField
        label="Current password"
        name="faceLoginPassword"
        type="password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        autoComplete="current-password"
        autoFocus
      />
      <Alert variant="danger">{error}</Alert>
      <div className="modal-actions">
        <Button variant="secondary" onClick={onCancel} disabled={submitting}>
          Cancel
        </Button>
        <Button type="submit" loading={submitting}>
          Turn on
        </Button>
      </div>
    </form>
  );
};

/**
 * Card of the Security settings page: "Sign in with face" (opt-in). Needs an
 * enrolled face (link to /face-check-in); turning it on asks for the current
 * password, turning it off doesn't. Says honestly what it does and doesn't do.
 * @param {Object} props
 * @param {{ faceLoginEnabled: boolean, faceLoginEnabledAt: string|null }|null} props.profile
 *   the face profile, null when no face is enrolled
 * @param {boolean} props.loading true while the profile loads
 * @param {boolean} props.saving true while a change is being saved
 * @param {(password: string) => Promise<void>} props.onEnable turns it on (throws the API's message)
 * @param {() => Promise<void>} props.onDisable turns it off
 * @returns {JSX.Element}
 */
const FaceSignInCard = ({ profile, loading, saving, onEnable, onDisable }) => {
  const [asking, setAsking] = useState(false);
  const enabled = Boolean(profile?.faceLoginEnabled);

  /**
   * @param {string} password the current password
   * @returns {Promise<void>}
   */
  const handleEnable = async (password) => {
    await onEnable(password);
    setAsking(false);
  };

  return (
    <section className="card card-pad mt-4 face-card">
      <div className="face-card-text">
        <div className="eyebrow">SIGN IN WITH FACE</div>
        <h3 className="card-title">
          {loading
            ? "Sign in with face"
            : enabled
              ? `On since ${formatDate(profile.faceLoginEnabledAt)}`
              : "Off"}
        </h3>
        <p className="subtitle">
          Optional: sign in by typing your email and looking at the camera
          instead of typing your password. It uses the face you enrolled for
          check-in and asks you to turn your head, so a printed photo is not
          enough, but it is a basic check: a video or a very good mask might
          fool it. Two-factor authentication still applies, and your password
          always works.
        </p>
        {!loading && !profile && (
          <p className="subtitle mt-2">
            Enroll your face first (Face check-in), then come back here.
          </p>
        )}
        {enabled && (
          <p className="subtitle mt-2">
            Replacing or deleting your face turns it off.
          </p>
        )}
      </div>

      {!loading &&
        (!profile ? (
          <Button to="/face-check-in">Set up face check-in</Button>
        ) : enabled ? (
          <Button variant="secondary" onClick={onDisable} loading={saving}>
            Turn off
          </Button>
        ) : (
          <Button onClick={() => setAsking(true)} disabled={saving}>
            Turn on
          </Button>
        ))}

      <Modal
        show={asking}
        title="Turn on sign in with face?"
        onClose={() => setAsking(false)}
      >
        <p className="mb-3">
          Enter your current password to confirm it is you.
        </p>
        <PasswordForm
          onSubmit={handleEnable}
          onCancel={() => setAsking(false)}
        />
      </Modal>
    </section>
  );
};

export default FaceSignInCard;

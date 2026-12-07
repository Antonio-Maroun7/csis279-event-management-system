import { useEffect, useRef, useState } from "react";
import Alert from "../../../shared/components/ui/Alert";
import Button from "../../../shared/components/ui/Button";
import CameraView from "../../../shared/components/ui/CameraView";
import FormField from "../../../shared/components/ui/FormField";
import Spinner from "../../../shared/components/ui/Spinner";
import useCamera from "../../../shared/hooks/useCamera";
import { email as validateEmail } from "../../../shared/utils/validators";
import useLoginLock from "../useLoginLock";

/** Seconds the user has to turn their head before photo 2 is taken. */
export const TURN_SECONDS = 3;

/** What to say for each direction of the challenge (the user's own left / right). */
const DIRECTIONS = {
  LEFT: { text: "LEFT", arrow: "←" },
  RIGHT: { text: "RIGHT", arrow: "→" },
};

/**
 * "Sign in with face" on the login page:
 * email → Start camera → "Look straight at the camera" + Take photo →
 * "Now turn your head to your LEFT / RIGHT and hold it" with a countdown (photo 2
 * is taken by itself) → onSubmit. The turn is the liveness challenge: a
 * printed photo can't do it. The camera stops as soon as photo 2 is taken
 * and when the form is left.
 *
 * @param {Object} props
 * @param {string} [props.initialEmail] the email typed on the password form
 * @param {() => Promise<{ challengeToken: string, direction: "LEFT"|"RIGHT" }>} props.startChallenge
 *   asks the API for a challenge (useAuth().startFaceLogin)
 * @param {(input: { email: string, challengeToken: string, frontImage: string,
 *   turnedImage: string }) => Promise<void>} props.onSubmit signs in (throws the API's error)
 * @param {(email: string) => void} props.onUsePassword back to the password form
 * @returns {JSX.Element}
 */
const FaceLoginForm = ({
  initialEmail = "",
  startChallenge,
  onSubmit,
  onUsePassword,
}) => {
  // "email" → "front" (camera, look straight) → "turn" (countdown) → "sending"
  const [step, setStep] = useState("email");
  const [email, setEmail] = useState(initialEmail);
  const [emailError, setEmailError] = useState("");
  const [error, setError] = useState("");
  const [challenge, setChallenge] = useState(null);
  const [countdown, setCountdown] = useState(TURN_SECONDS);
  const timersRef = useRef([]);
  const { isLocked, noteError } = useLoginLock();
  const camera = useCamera({ facingMode: "user" });
  const { start, stop, capture } = camera;

  const cameraOn = step === "front" || step === "turn";
  const locked = isLocked(email);
  const direction = challenge ? DIRECTIONS[challenge.direction] : null;

  // the camera runs only while a photo is to be taken
  useEffect(() => {
    if (cameraOn) {
      start();
    } else {
      stop();
    }
  }, [cameraOn, start, stop]);

  /** Cancels the countdown. */
  const clearTimers = () => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
  };
  // leaving the page cancels a running countdown
  useEffect(() => clearTimers, []);

  /**
   * Back to the email step with the API's message (the camera stops).
   * @param {Error} err what failed
   */
  const fail = (err) => {
    clearTimers();
    noteError(err, email);
    setError(
      err.message || "Face sign-in failed. Try again or use your password.",
    );
    setChallenge(null);
    setStep("email");
  };

  /**
   * Step 1: checks the email, starts the camera and asks for a challenge.
   * @param {React.FormEvent} event the form submit
   * @returns {Promise<void>}
   */
  const handleStart = async (event) => {
    event.preventDefault();
    const invalid = validateEmail(email);
    setEmailError(invalid || "");
    if (invalid) return;

    setError("");
    setChallenge(null);
    setStep("front");
    try {
      setChallenge(await startChallenge());
    } catch (err) {
      fail(err);
    }
  };

  /**
   * Photo 2, at the end of the countdown, then the sign-in.
   * @param {string} frontImage photo 1
   * @param {{ challengeToken: string }} current the challenge
   * @returns {Promise<void>}
   */
  const finish = async (frontImage, current) => {
    const turnedImage = capture();
    if (!turnedImage) {
      fail(new Error("The camera stopped. Please try again."));
      return;
    }
    setStep("sending");
    try {
      await onSubmit({
        email: email.trim(),
        challengeToken: current.challengeToken,
        frontImage,
        turnedImage,
      });
      // signed in: the page changes (session or /2fa)
    } catch (err) {
      fail(err);
    }
  };

  /** Step 2: photo 1 (looking straight), then the turn with its countdown. */
  const takeFrontPhoto = () => {
    const frontImage = capture();
    if (!frontImage) {
      setError("The camera is not ready yet");
      return;
    }
    setError("");
    setCountdown(TURN_SECONDS);
    setStep("turn");
    clearTimers();
    for (let second = 1; second < TURN_SECONDS; second += 1) {
      timersRef.current.push(
        setTimeout(() => setCountdown(TURN_SECONDS - second), second * 1000),
      );
    }
    timersRef.current.push(
      setTimeout(() => finish(frontImage, challenge), TURN_SECONDS * 1000),
    );
  };

  return (
    <div className="face-login">
      <div className="eyebrow">WELCOME BACK</div>
      <h2>Sign in with face</h2>
      <p className="subtitle">
        For accounts that turned it on in Security settings. Your photos are
        only used for this sign-in and are not stored.
      </p>

      <Alert variant="danger" onClose={() => setError("")}>
        {error}
      </Alert>

      {step === "email" && (
        <form onSubmit={handleStart} noValidate>
          <FormField
            label="Email address"
            name="email"
            type="email"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              setEmailError("");
            }}
            error={emailError}
            autoComplete="email"
            placeholder="you@example.com"
            autoFocus
          />
          <Button
            type="submit"
            full
            disabled={locked}
            aria-describedby={locked ? "face-login-locked" : undefined}
          >
            {error ? "Try again" : "Start camera"}
          </Button>
          {locked && (
            <p id="face-login-locked" className="auth-hint">
              Sign-in is paused for this email. You can try again later.
            </p>
          )}
        </form>
      )}

      {cameraOn && (
        <>
          <p className="face-login-step" aria-live="assertive">
            {step === "front"
              ? "Look straight at the camera, then press Take photo."
              : `Now turn your head to your ${direction.text} ${direction.arrow} and hold it`}
          </p>
          <CameraView {...camera} label="Camera: put your face in the oval">
            {step === "turn" && (
              <div className="face-login-countdown" aria-hidden="true">
                <span>{direction.arrow}</span>
                {countdown}
              </div>
            )}
          </CameraView>
          {step === "front" && (
            <Button
              full
              className="mt-3"
              onClick={takeFrontPhoto}
              disabled={!camera.ready || !challenge}
            >
              Take photo
            </Button>
          )}
        </>
      )}

      {step === "sending" && (
        <div className="card mt-3">
          <Spinner label="Checking your face..." />
        </div>
      )}

      <div className="divider">or</div>
      <p className="auth-switch">
        <button
          type="button"
          className="link-button"
          onClick={() => onUsePassword(email)}
          disabled={step === "sending"}
        >
          Use my password instead
        </button>
      </p>
    </div>
  );
};

export default FaceLoginForm;

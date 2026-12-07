import { Link, useLocation } from "react-router-dom";
import useForm from "../../../shared/hooks/useForm";
import Alert from "../../../shared/components/ui/Alert";
import Button from "../../../shared/components/ui/Button";
import FormField from "../../../shared/components/ui/FormField";
import { validateLogin } from "../authValidation";
import useLoginLock from "../useLoginLock";

/**
 * Email + password form. onSubmit(values) does the API call.
 * After too many failed attempts the API answers TOO_MANY_REQUESTS: the
 * message stays in the alert, the email stays typed, and "Sign in" is
 * disabled for that email until the time is over.
 * @param {Object} props
 * @param {(values: { email: string, password: string, remember: boolean }) => Promise<void>} props.onSubmit
 *   signs in; throws the API's error
 * @param {string} [props.notice] an info message (e.g. "Please sign in to continue.")
 * @param {string} [props.initialEmail] the email to start with (coming back from the face sign-in)
 * @param {(email: string) => void} [props.onUseFace] shows the "Sign in with face" button
 * @returns {JSX.Element}
 */
const LoginForm = ({ onSubmit, notice, initialEmail = "", onUseFace }) => {
  // passed on to /register, so a new account also comes back to that page
  const { state } = useLocation();
  const lock = useLoginLock();
  const {
    values,
    errors,
    formError,
    setFormError,
    submitting,
    handleChange,
    handleSubmit,
  } = useForm(
    { email: initialEmail, password: "", remember: true },
    validateLogin,
  );
  const locked = lock.isLocked(values.email);

  /**
   * Signs in; remembers a lock for this email (the error is still shown by useForm).
   * @param {{ email: string, password: string, remember: boolean }} formValues
   * @returns {Promise<void>}
   */
  const submit = async (formValues) => {
    try {
      await onSubmit(formValues);
    } catch (error) {
      lock.noteError(error, formValues.email);
      throw error;
    }
  };

  return (
    <form onSubmit={handleSubmit(submit)} noValidate>
      <div className="eyebrow">WELCOME BACK</div>
      <h2>Sign in to EventFlow</h2>
      <p className="subtitle">Use your account to continue.</p>

      {notice && !formError && <Alert variant="info">{notice}</Alert>}
      <Alert variant="danger" onClose={() => setFormError("")}>
        {formError}
      </Alert>

      <FormField
        label="Email address"
        name="email"
        type="email"
        value={values.email}
        onChange={handleChange}
        error={errors.email}
        autoComplete="email"
        placeholder="you@example.com"
        autoFocus={!initialEmail}
      />
      <FormField
        label="Password"
        name="password"
        type="password"
        value={values.password}
        onChange={handleChange}
        error={errors.password}
        autoComplete="current-password"
        placeholder="Your password"
        autoFocus={Boolean(initialEmail)}
      />

      <div className="form-options">
        <label className="checkbox">
          <input
            type="checkbox"
            name="remember"
            checked={values.remember}
            onChange={handleChange}
          />
          Remember me
        </label>
      </div>

      <Button
        type="submit"
        full
        loading={submitting}
        disabled={locked}
        aria-describedby={locked ? "login-locked" : undefined}
      >
        {submitting ? "Signing in..." : "Sign in"}
      </Button>
      {locked && (
        <p id="login-locked" className="auth-hint">
          Sign-in is paused for this email. You can try again later.
        </p>
      )}

      {onUseFace && (
        <Button
          variant="secondary"
          full
          className="mt-3"
          onClick={() => onUseFace(values.email)}
        >
          Sign in with face
        </Button>
      )}

      <div className="divider">or</div>
      <p className="auth-switch">
        New to EventFlow?{" "}
        <Link to="/register" state={state} className="link">
          Create account
        </Link>
      </p>
    </form>
  );
};

export default LoginForm;

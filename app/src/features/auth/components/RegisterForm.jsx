import { Link, useLocation } from "react-router-dom";
import useForm from "../../../shared/hooks/useForm";
import Alert from "../../../shared/components/ui/Alert";
import Button from "../../../shared/components/ui/Button";
import FormField from "../../../shared/components/ui/FormField";
import { validateRegister } from "../authValidation";

const INITIAL_VALUES = {
  firstName: "",
  lastName: "",
  email: "",
  password: "",
  confirmPassword: "",
};

/**
 * Sign-up form. onSubmit(values) does the API call.
 */
const RegisterForm = ({ onSubmit }) => {
  // passed on to /login: "where to go after signing in" is kept
  const { state } = useLocation();
  const {
    values,
    errors,
    formError,
    setFormError,
    submitting,
    handleChange,
    handleSubmit,
  } = useForm(INITIAL_VALUES, validateRegister);

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <div className="eyebrow">CREATE ACCOUNT</div>
      <h2>Join EventFlow</h2>
      <p className="subtitle">Attendee accounts are created by default.</p>

      <Alert variant="danger" onClose={() => setFormError("")}>
        {formError}
      </Alert>

      <div className="form-row">
        <FormField
          label="First name"
          name="firstName"
          value={values.firstName}
          onChange={handleChange}
          error={errors.firstName}
          autoComplete="given-name"
          placeholder="Antonio"
          maxLength={60}
          autoFocus
        />
        <FormField
          label="Last name"
          name="lastName"
          value={values.lastName}
          onChange={handleChange}
          error={errors.lastName}
          autoComplete="family-name"
          placeholder="Maroun"
          maxLength={60}
        />
      </div>
      <FormField
        label="Email address"
        name="email"
        type="email"
        value={values.email}
        onChange={handleChange}
        error={errors.email}
        autoComplete="email"
        placeholder="antonio@example.com"
      />
      <FormField
        label="Password"
        name="password"
        type="password"
        value={values.password}
        onChange={handleChange}
        error={errors.password}
        autoComplete="new-password"
        placeholder="Minimum 8 characters"
        help="At least 8 characters with a letter and a number."
      />
      <FormField
        label="Confirm password"
        name="confirmPassword"
        type="password"
        value={values.confirmPassword}
        onChange={handleChange}
        error={errors.confirmPassword}
        autoComplete="new-password"
        placeholder="Repeat password"
      />

      <Button type="submit" full loading={submitting}>
        {submitting ? "Creating account..." : "Create account"}
      </Button>

      <p className="auth-switch mt-3">
        Already have an account?{" "}
        <Link to="/login" state={state} className="link">
          Sign in
        </Link>
      </p>
    </form>
  );
};

export default RegisterForm;

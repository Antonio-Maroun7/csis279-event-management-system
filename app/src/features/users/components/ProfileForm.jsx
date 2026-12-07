import useForm from "../../../shared/hooks/useForm";
import Alert from "../../../shared/components/ui/Alert";
import Button from "../../../shared/components/ui/Button";
import FormField from "../../../shared/components/ui/FormField";
import { validateProfile } from "../userValidation";

/**
 * Edit first / last name. The email and role cannot be changed here.
 * @param {Object} props
 * @param {{ firstName: string, lastName: string, email: string }} props.user the logged-in user
 * @param {(values: { firstName: string, lastName: string }) => Promise<void>} props.onSave saves the form; may throw
 * @param {() => void} props.onCancel leaves edit mode
 * @returns {JSX.Element}
 */
const ProfileForm = ({ user, onSave, onCancel }) => {
  const { values, errors, formError, submitting, handleChange, handleSubmit } =
    useForm(
      { firstName: user.firstName, lastName: user.lastName },
      validateProfile,
    );

  return (
    <form onSubmit={handleSubmit(onSave)} noValidate>
      <Alert variant="danger">{formError}</Alert>

      <FormField
        label="First name"
        name="firstName"
        value={values.firstName}
        onChange={handleChange}
        error={errors.firstName}
        maxLength={60}
        autoFocus
      />
      <FormField
        label="Last name"
        name="lastName"
        value={values.lastName}
        onChange={handleChange}
        error={errors.lastName}
        maxLength={60}
      />
      <FormField
        label="Email"
        name="email"
        value={user.email}
        disabled
        help="Your email is used to sign in and cannot be changed."
      />

      <div className="form-actions">
        <Button variant="ghost" onClick={onCancel} disabled={submitting}>
          Cancel
        </Button>
        <Button type="submit" loading={submitting}>
          Save changes
        </Button>
      </div>
    </form>
  );
};

export default ProfileForm;

import useForm from "../../../shared/hooks/useForm";
import Alert from "../../../shared/components/ui/Alert";
import Button from "../../../shared/components/ui/Button";
import FormField from "../../../shared/components/ui/FormField";
import Modal from "../../../shared/components/ui/Modal";
import { validateUserCreate, validateUserEdit } from "../userValidation";

/**
 * The form inside the dialog. It is only mounted while the dialog is open, so
 * it starts with the user's values (or empty) every time.
 * @param {Object} props
 * @param {Object|null} props.user the user to edit; null creates a new one
 * @param {(values: Object) => Promise<void>} props.onSubmit saves the valid values; may throw
 * @param {() => void} props.onCancel closes the dialog
 * @returns {JSX.Element}
 */
const UserForm = ({ user, onSubmit, onCancel }) => {
  const creating = !user;
  const { values, errors, formError, submitting, handleChange, handleSubmit } =
    useForm(
      {
        firstName: user?.firstName ?? "",
        lastName: user?.lastName ?? "",
        email: user?.email ?? "",
        password: "",
      },
      creating ? validateUserCreate : validateUserEdit,
    );

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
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
        type="email"
        value={values.email}
        onChange={handleChange}
        error={errors.email}
        maxLength={255}
        autoComplete="off"
      />
      {creating && (
        <FormField
          label="Password"
          name="password"
          type="password"
          value={values.password}
          onChange={handleChange}
          error={errors.password}
          autoComplete="new-password"
          help="At least 8 characters with a letter and a number. The new user gets the default role."
        />
      )}

      <div className="modal-actions">
        <Button variant="ghost" onClick={onCancel} disabled={submitting}>
          Cancel
        </Button>
        <Button type="submit" loading={submitting}>
          {creating ? "Create user" : "Save changes"}
        </Button>
      </div>
    </form>
  );
};

/**
 * Dialog to create a user (user = null) or edit one.
 * @param {Object} props
 * @param {boolean} props.show whether the dialog is open
 * @param {Object|null} props.user the user to edit; null creates a new one
 * @param {(values: Object) => Promise<void>} props.onSubmit saves the form
 * @param {() => void} props.onClose closes the dialog
 * @returns {JSX.Element}
 */
const UserFormModal = ({ show, user, onSubmit, onClose }) => {
  return (
    <Modal
      show={show}
      title={user ? "Edit user" : "New user"}
      icon="◎"
      onClose={onClose}
    >
      <UserForm user={user} onSubmit={onSubmit} onCancel={onClose} />
    </Modal>
  );
};

export default UserFormModal;

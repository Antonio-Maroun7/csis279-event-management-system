import { useState } from "react";
import useForm from "../../../shared/hooks/useForm";
import Alert from "../../../shared/components/ui/Alert";
import Button from "../../../shared/components/ui/Button";
import FormField from "../../../shared/components/ui/FormField";
import Modal from "../../../shared/components/ui/Modal";
import { validateChangePassword } from "../userValidation";

const INITIAL_VALUES = {
  currentPassword: "",
  newPassword: "",
  confirmPassword: "",
};

/**
 * The change-password form. It is only mounted while the dialog is open, so it
 * starts empty every time. The API allows 5 attempts per minute: when it
 * refuses (TOO_MANY_REQUESTS) the message is shown as a warning, not as an error.
 * @param {Object} props
 * @param {(values: Object) => Promise<void>} props.onSubmit called with the valid values; may throw
 * @param {() => void} props.onCancel closes the dialog
 * @returns {JSX.Element}
 */
const ChangePasswordForm = ({ onSubmit, onCancel }) => {
  const [throttled, setThrottled] = useState(false);
  const { values, errors, formError, submitting, handleChange, handleSubmit } =
    useForm(INITIAL_VALUES, validateChangePassword);

  /**
   * @param {Object} formValues the valid values
   * @returns {Promise<void>}
   * @throws rethrows the error so useForm shows its message
   */
  const submit = async (formValues) => {
    setThrottled(false);
    try {
      await onSubmit(formValues);
    } catch (error) {
      setThrottled(error.code === "TOO_MANY_REQUESTS");
      throw error;
    }
  };

  return (
    <form onSubmit={handleSubmit(submit)} noValidate>
      <Alert variant={throttled ? "warning" : "danger"}>{formError}</Alert>

      <FormField
        label="Current password"
        name="currentPassword"
        type="password"
        value={values.currentPassword}
        onChange={handleChange}
        error={errors.currentPassword}
        autoComplete="current-password"
        autoFocus
      />
      <FormField
        label="New password"
        name="newPassword"
        type="password"
        value={values.newPassword}
        onChange={handleChange}
        error={errors.newPassword}
        autoComplete="new-password"
        help="At least 8 characters with a letter and a number."
      />
      <FormField
        label="Confirm new password"
        name="confirmPassword"
        type="password"
        value={values.confirmPassword}
        onChange={handleChange}
        error={errors.confirmPassword}
        autoComplete="new-password"
      />

      <div className="modal-actions">
        <Button variant="ghost" onClick={onCancel} disabled={submitting}>
          Cancel
        </Button>
        <Button type="submit" loading={submitting}>
          Update password
        </Button>
      </div>
    </form>
  );
};

/**
 * Dialog with the change-password form.
 * @param {Object} props
 * @param {boolean} props.show whether the dialog is open
 * @param {(values: Object) => Promise<void>} props.onSubmit saves the new password
 * @param {() => void} props.onClose closes the dialog
 * @returns {JSX.Element}
 */
const ChangePasswordModal = ({ show, onSubmit, onClose }) => {
  return (
    <Modal show={show} title="Change password" icon="⚿" onClose={onClose}>
      <ChangePasswordForm onSubmit={onSubmit} onCancel={onClose} />
    </Modal>
  );
};

export default ChangePasswordModal;

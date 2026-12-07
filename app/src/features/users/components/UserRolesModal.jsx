import { useState } from "react";
import Alert from "../../../shared/components/ui/Alert";
import Button from "../../../shared/components/ui/Button";
import Modal from "../../../shared/components/ui/Modal";
import { getFullName } from "../../../shared/utils/format";

/**
 * The checkbox list inside the dialog (mounted only while it is open, so it
 * always starts from the user's current roles).
 * @param {Object} props
 * @param {Object} props.user the user whose roles are edited
 * @param {Array<{ id: number, name: string, description: string|null }>} props.roles every role
 * @param {(roleIds: number[]) => Promise<void>} props.onSubmit saves the selection; may throw
 * @param {() => void} props.onCancel closes the dialog
 * @returns {JSX.Element}
 */
const UserRolesForm = ({ user, roles, onSubmit, onCancel }) => {
  const [selected, setSelected] = useState(() =>
    user.roles.map((role) => role.id),
  );
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  /**
   * Adds or removes a role from the selection.
   * @param {number} roleId
   */
  const toggle = (roleId) =>
    setSelected((current) =>
      current.includes(roleId)
        ? current.filter((id) => id !== roleId)
        : [...current, roleId],
    );

  /**
   * Saves the selection; the API's message is shown here when it refuses
   * (e.g. your own roles, or the last admin).
   * @param {React.FormEvent} event
   * @returns {Promise<void>}
   */
  const handleSubmit = async (event) => {
    event.preventDefault();
    try {
      setSubmitting(true);
      setError("");
      await onSubmit(selected);
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <Alert variant="danger">{error}</Alert>

      <fieldset className="field fieldset-reset" disabled={submitting}>
        <legend className="label">Roles of {getFullName(user)}</legend>
        {roles.map((role) => (
          <div key={role.id} className="mt-2">
            <label className="checkbox">
              <input
                type="checkbox"
                checked={selected.includes(role.id)}
                onChange={() => toggle(role.id)}
              />
              <b>{role.name}</b>
            </label>
            {role.description && (
              <div className="small">{role.description}</div>
            )}
          </div>
        ))}
      </fieldset>

      <div className="modal-actions">
        <Button variant="ghost" onClick={onCancel} disabled={submitting}>
          Cancel
        </Button>
        <Button type="submit" loading={submitting}>
          Save roles
        </Button>
      </div>
    </form>
  );
};

/**
 * Dialog to choose the roles of a user (replaces the old list).
 * @param {Object} props
 * @param {Object|null} props.user the user; null keeps the dialog closed
 * @param {Array<Object>} props.roles every role
 * @param {(roleIds: number[]) => Promise<void>} props.onSubmit saves the selection
 * @param {() => void} props.onClose closes the dialog
 * @returns {JSX.Element}
 */
const UserRolesModal = ({ user, roles, onSubmit, onClose }) => {
  return (
    <Modal show={Boolean(user)} title="Assign roles" icon="✦" onClose={onClose}>
      {user && (
        <UserRolesForm
          user={user}
          roles={roles}
          onSubmit={onSubmit}
          onCancel={onClose}
        />
      )}
    </Modal>
  );
};

export default UserRolesModal;

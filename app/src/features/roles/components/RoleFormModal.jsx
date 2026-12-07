import { useState } from "react";
import useForm from "../../../shared/hooks/useForm";
import Alert from "../../../shared/components/ui/Alert";
import Button from "../../../shared/components/ui/Button";
import FormField from "../../../shared/components/ui/FormField";
import Modal from "../../../shared/components/ui/Modal";
import { validateRole } from "../roleValidation";

/**
 * The form inside the dialog. It is only mounted while the dialog is open, so
 * it starts from the role's values (or empty) every time.
 * @param {Object} props
 * @param {Object|null} props.role the role to edit; null creates a new one
 * @param {Array<{ resource: string, permissions: Array<Object> }>} props.groups the
 *   permissions grouped by resource (from selectPermissionGroups)
 * @param {boolean} props.readOnly true to only show the role (built-in role, or no roles:manage)
 * @param {(input: Object) => Promise<void>} props.onSubmit saves the role; may throw
 * @param {() => void} props.onCancel closes the dialog
 * @returns {JSX.Element}
 */
const RoleForm = ({ role, groups, readOnly, onSubmit, onCancel }) => {
  const [permissions, setPermissions] = useState(role?.permissions ?? []);
  const { values, errors, formError, submitting, handleChange, handleSubmit } =
    useForm(
      {
        name: role?.name ?? "",
        description: role?.description ?? "",
        isDefault: role?.isDefault ?? false,
      },
      validateRole,
    );

  /**
   * Adds or removes one permission code.
   * @param {string} code e.g. "users:read"
   */
  const toggle = (code) =>
    setPermissions((current) =>
      current.includes(code)
        ? current.filter((item) => item !== code)
        : [...current, code],
    );

  /**
   * Selects every permission of a resource, or clears them when all are selected.
   * @param {Array<{ code: string }>} items the permissions of the resource
   */
  const toggleGroup = (items) => {
    const codes = items.map((item) => item.code);
    const allSelected = codes.every((code) => permissions.includes(code));
    setPermissions((current) => [
      ...current.filter((code) => !codes.includes(code)),
      ...(allSelected ? [] : codes),
    ]);
  };

  /**
   * Sends the form with the trimmed text and the chosen permission codes.
   * @param {{ name: string, description: string, isDefault: boolean }} formValues
   * @returns {Promise<void>}
   */
  const submit = (formValues) =>
    onSubmit({
      name: formValues.name.trim(),
      description: formValues.description.trim() || null,
      isDefault: formValues.isDefault,
      permissions,
    });

  return (
    <form onSubmit={handleSubmit(submit)} noValidate>
      {readOnly && role?.isSystem && (
        <Alert variant="info" className="mb-3">
          The {role.name} role is built in and can&apos;t be changed.
        </Alert>
      )}
      <Alert variant="danger">{formError}</Alert>

      <fieldset className="fieldset-reset" disabled={readOnly || submitting}>
        <FormField
          label="Name"
          name="name"
          value={values.name}
          onChange={handleChange}
          error={errors.name}
          maxLength={50}
          autoFocus
        />
        <FormField
          label="Description"
          name="description"
          value={values.description}
          onChange={handleChange}
        />
        <div className="field">
          <label className="checkbox">
            <input
              type="checkbox"
              name="isDefault"
              checked={values.isDefault}
              onChange={handleChange}
            />
            Give this role to new accounts
          </label>
        </div>

        <div className="label">Permissions ({permissions.length})</div>
        <div className="permission-groups">
          {groups.map(({ resource, permissions: items }) => (
            <div key={resource}>
              <div className="permission-group-head">
                <b>{resource}</b>
                {!readOnly && (
                  <button
                    type="button"
                    className="link-button"
                    onClick={() => toggleGroup(items)}
                  >
                    {items.every((item) => permissions.includes(item.code))
                      ? "Clear"
                      : "Select all"}
                  </button>
                )}
              </div>
              <div className="permission-list">
                {items.map((permission) => (
                  <label
                    key={permission.code}
                    className="checkbox"
                    title={permission.description ?? permission.code}
                  >
                    <input
                      type="checkbox"
                      checked={permissions.includes(permission.code)}
                      onChange={() => toggle(permission.code)}
                    />
                    {permission.action.replaceAll("_", " ")}
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>
      </fieldset>

      <div className="modal-actions">
        <Button variant="ghost" onClick={onCancel} disabled={submitting}>
          {readOnly ? "Close" : "Cancel"}
        </Button>
        {!readOnly && (
          <Button type="submit" loading={submitting}>
            {role ? "Save changes" : "Create role"}
          </Button>
        )}
      </div>
    </form>
  );
};

/**
 * Dialog to create a role, edit one, or just look at it (read-only).
 * @param {Object} props
 * @param {{ role: Object|null }|null} props.state null keeps it closed; role null creates a role
 * @param {Array<Object>} props.groups the permissions grouped by resource
 * @param {boolean} props.canManage whether the user has roles:manage
 * @param {(input: Object) => Promise<void>} props.onSubmit saves the role
 * @param {() => void} props.onClose closes the dialog
 * @returns {JSX.Element}
 */
const RoleFormModal = ({ state, groups, canManage, onSubmit, onClose }) => {
  const role = state?.role ?? null;
  const readOnly = !canManage || Boolean(role?.isSystem);

  return (
    <Modal
      show={Boolean(state)}
      title={role ? (readOnly ? role.name : "Edit role") : "New role"}
      icon="✦"
      onClose={onClose}
    >
      {state && (
        <RoleForm
          role={role}
          groups={groups}
          readOnly={readOnly}
          onSubmit={onSubmit}
          onCancel={onClose}
        />
      )}
    </Modal>
  );
};

export default RoleFormModal;

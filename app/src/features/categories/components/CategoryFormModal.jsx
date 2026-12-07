import useForm from "../../../shared/hooks/useForm";
import Alert from "../../../shared/components/ui/Alert";
import Button from "../../../shared/components/ui/Button";
import FormField from "../../../shared/components/ui/FormField";
import Modal from "../../../shared/components/ui/Modal";
import { validateCategory } from "../categoryValidation";

/**
 * The form is only mounted while the dialog is open,
 * so it starts with the right values every time.
 * @param {{
 *   category: Object|null,
 *   onSubmit: (values: { name: string, description: string|null, isActive: boolean }) => Promise<void>,
 *   onCancel: () => void
 * }} props an error thrown by onSubmit (the API's message) is shown in the form
 * @returns {JSX.Element}
 */
const CategoryForm = ({ category, onSubmit, onCancel }) => {
  const { values, errors, formError, submitting, handleChange, handleSubmit } =
    useForm(
      {
        name: category?.name ?? "",
        description: category?.description ?? "",
        isActive: category?.isActive ?? true,
      },
      validateCategory,
    );

  // trim the text; an empty description is sent as null
  const submit = (formValues) =>
    onSubmit({
      name: formValues.name.trim(),
      description: formValues.description.trim() || null,
      isActive: formValues.isActive,
    });

  return (
    <form onSubmit={handleSubmit(submit)} noValidate>
      <Alert variant="danger">{formError}</Alert>

      <FormField
        label="Category name"
        name="name"
        value={values.name}
        onChange={handleChange}
        error={errors.name}
        placeholder="e.g. Technology"
        help="Up to 100 characters. Two categories cannot have the same name."
        autoFocus
      />
      <FormField
        as="textarea"
        label="Description (optional)"
        name="description"
        rows={3}
        value={values.description}
        onChange={handleChange}
        error={errors.description}
        placeholder="What kind of events belong here?"
        help="Up to 500 characters."
      />
      <div className="field">
        <label className="checkbox">
          <input
            type="checkbox"
            name="isActive"
            checked={values.isActive}
            onChange={handleChange}
          />
          Visible: organizers can pick it for new events
        </label>
      </div>

      <div className="modal-actions">
        <Button variant="ghost" onClick={onCancel} disabled={submitting}>
          Cancel
        </Button>
        <Button type="submit" loading={submitting}>
          {category ? "Save changes" : "Add category"}
        </Button>
      </div>
    </form>
  );
};

/**
 * One dialog for both actions:
 * - category = null  -> "Add category"
 * - category = {...} -> "Edit category"
 * @param {{
 *   show: boolean,
 *   category: Object|null,
 *   onSubmit: Function,
 *   onClose: () => void
 * }} props
 * @returns {JSX.Element}
 */
const CategoryFormModal = ({ show, category, onSubmit, onClose }) => {
  return (
    <Modal
      show={show}
      title={category ? "Edit category" : "Add category"}
      icon="#"
      onClose={onClose}
    >
      <CategoryForm
        category={category}
        onSubmit={onSubmit}
        onCancel={onClose}
      />
    </Modal>
  );
};

export default CategoryFormModal;

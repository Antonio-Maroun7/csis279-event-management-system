import useForm from "../../../shared/hooks/useForm";
import Alert from "../../../shared/components/ui/Alert";
import Button from "../../../shared/components/ui/Button";
import FormField from "../../../shared/components/ui/FormField";
import Modal from "../../../shared/components/ui/Modal";
import { MAX_VENUE_CAPACITY, validateVenue } from "../venueValidation";

const EMPTY_VENUE = { name: "", address: "", city: "", maxCapacity: "" };

/**
 * The form is only mounted while the dialog is open,
 * so it starts with the right values every time.
 * @param {{
 *   venue: Object|null,
 *   onSubmit: (values: { name: string, address: string, city: string, maxCapacity: number }) => Promise<void>,
 *   onCancel: () => void
 * }} props an error thrown by onSubmit (the database's message, e.g. a capacity
 *   below an event's capacity) is shown in the form
 * @returns {JSX.Element}
 */
const VenueForm = ({ venue, onSubmit, onCancel }) => {
  const { values, errors, formError, submitting, handleChange, handleSubmit } =
    useForm(
      venue
        ? {
            name: venue.name,
            address: venue.address,
            city: venue.city,
            maxCapacity: String(venue.maxCapacity),
          }
        : EMPTY_VENUE,
      validateVenue,
    );

  // trim the text and send the capacity as a number
  const submit = (formValues) =>
    onSubmit({
      name: formValues.name.trim(),
      address: formValues.address.trim(),
      city: formValues.city.trim(),
      maxCapacity: Number(formValues.maxCapacity),
    });

  return (
    <form onSubmit={handleSubmit(submit)} noValidate>
      <Alert variant="danger">{formError}</Alert>

      <FormField
        label="Venue name"
        name="name"
        value={values.name}
        onChange={handleChange}
        error={errors.name}
        placeholder="e.g. Innovation Hall"
        autoFocus
      />
      <FormField
        label="Address"
        name="address"
        value={values.address}
        onChange={handleChange}
        error={errors.address}
        placeholder="e.g. University Campus, Block A"
      />
      <div className="form-row">
        <FormField
          label="City"
          name="city"
          value={values.city}
          onChange={handleChange}
          error={errors.city}
          placeholder="e.g. Koura"
        />
        <FormField
          label="Max capacity"
          name="maxCapacity"
          type="number"
          min="1"
          max={MAX_VENUE_CAPACITY}
          step="1"
          value={values.maxCapacity}
          onChange={handleChange}
          error={errors.maxCapacity}
          placeholder="e.g. 300"
        />
      </div>

      {venue?.eventCount > 0 && (
        <div className="notice notice-info mb-3">
          This venue already hosts {venue.eventCount}{" "}
          {venue.eventCount === 1 ? "event" : "events"}. The capacity cannot go
          below the seats of an event held here.
        </div>
      )}

      <div className="modal-actions">
        <Button variant="ghost" onClick={onCancel} disabled={submitting}>
          Cancel
        </Button>
        <Button type="submit" loading={submitting}>
          {venue ? "Save changes" : "Add venue"}
        </Button>
      </div>
    </form>
  );
};

/**
 * One dialog for both actions:
 * - venue = null  -> "Add venue"
 * - venue = {...} -> "Edit venue"
 * @param {{ show: boolean, venue: Object|null, onSubmit: Function, onClose: () => void }} props
 * @returns {JSX.Element}
 */
const VenueFormModal = ({ show, venue, onSubmit, onClose }) => {
  return (
    <Modal
      show={show}
      title={venue ? "Edit venue" : "Add venue"}
      icon="⌂"
      onClose={onClose}
    >
      <VenueForm venue={venue} onSubmit={onSubmit} onCancel={onClose} />
    </Modal>
  );
};

export default VenueFormModal;

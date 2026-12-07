import useForm from "../../../shared/hooks/useForm";
import Alert from "../../../shared/components/ui/Alert";
import FormField from "../../../shared/components/ui/FormField";
import {
  EventStatus,
  toDateTimeLocal,
  toIsoWithTimezone,
} from "../eventFormat";
import { validateEvent } from "../eventValidation";
import PublishCheckCard from "./PublishCheckCard";

const EMPTY_EVENT = {
  title: "",
  categoryId: "",
  description: "",
  venueId: "",
  capacity: "",
  startTime: "",
  endTime: "",
  price: "0",
};

/**
 * Event from the API -> form values (all strings).
 * @param {Object} event
 * @returns {Object}
 */
const toFormValues = (event) => ({
  title: event.title,
  categoryId: String(event.categoryId),
  description: event.description || "",
  venueId: String(event.venueId),
  capacity: String(event.capacity),
  startTime: toDateTimeLocal(event.startTime),
  endTime: toDateTimeLocal(event.endTime),
  price: String(event.price),
});

/**
 * Form values -> the API's input (numbers, ISO dates with the user's time zone).
 * @param {Object} values the form values
 * @returns {Object} the EventInput
 */
const toEventInput = (values) => ({
  title: values.title.trim(),
  description: values.description.trim() || null,
  categoryId: Number(values.categoryId),
  venueId: Number(values.venueId),
  capacity: Number(values.capacity),
  startTime: toIsoWithTimezone(values.startTime),
  endTime: toIsoWithTimezone(values.endTime),
  price: Number(values.price),
});

/**
 * true when a datetime-local value is later than now.
 * @param {string} value
 * @returns {boolean}
 */
const isInFuture = (value) => Boolean(value) && new Date(value) > new Date();

/**
 * Create / edit form (design 08). The side card holds the buttons.
 * Errors thrown by `onSave` (the database's messages: double booking, start
 * in the past, capacity below the confirmed registrations...) are shown at
 * the top of the form.
 * @param {Object} props
 * @param {Object|null} props.event the event being edited; null when creating
 * @param {Array<{ id: number, name: string }>} props.categories the categories the user can pick
 * @param {Array<{ id: number, name: string, city: string, maxCapacity: number }>} props.venues
 * @param {(input: Object, action: "draft"|"publish"|"save") => Promise<void>} props.onSave
 * @param {() => void} props.onCancelEvent opens the cancel dialog (edit only)
 * @returns {JSX.Element}
 */
const EventForm = ({ event, categories, venues, onSave, onCancelEvent }) => {
  const isNew = !event;
  const original = event ? toFormValues(event) : EMPTY_EVENT;

  // a hidden category can't be picked for new events, but the event being
  // edited may already use one: keep it in the list so the select shows it
  const categoryOptions =
    event && !categories.some((category) => category.id === event.categoryId)
      ? [...categories, event.category]
      : categories;

  // the selected venue is needed by the validation (capacity) and the checklist
  const findVenue = (venueId) =>
    venues.find((venue) => String(venue.id) === String(venueId));

  // a running event keeps its start time: it only has to be in the future if it changes
  const validate = (values) =>
    validateEvent(values, {
      venue: findVenue(values.venueId),
      startMustBeFuture: isNew || values.startTime !== original.startTime,
    });

  const { values, errors, formError, submitting, handleChange, handleSubmit } =
    useForm(original, validate);

  const venue = findVenue(values.venueId);
  const start = new Date(values.startTime);
  const end = new Date(values.endTime);

  const checks = [
    {
      label: "Required information is filled in",
      done: Boolean(
        values.title.trim() &&
        values.categoryId &&
        values.venueId &&
        values.capacity &&
        values.startTime &&
        values.endTime &&
        String(values.price).trim(),
      ),
    },
    {
      label: venue
        ? `Capacity fits ${venue.name} (${venue.maxCapacity} seats)`
        : "Capacity fits the selected venue",
      done: Boolean(
        venue &&
        Number(values.capacity) >= 1 &&
        Number(values.capacity) <= venue.maxCapacity,
      ),
    },
    {
      label: "End time is after the start time",
      done: Boolean(values.startTime && values.endTime && end > start),
    },
    {
      label: "Start time is in the future",
      done: isInFuture(values.startTime),
    },
  ];

  const save = (action) =>
    handleSubmit((formValues) => onSave(toEventInput(formValues), action));

  return (
    <form
      className="form-layout"
      onSubmit={save(isNew ? "draft" : "save")}
      noValidate
    >
      <section className="card card-pad">
        <Alert variant="danger">{formError}</Alert>

        <div className="form-row">
          <FormField
            label="Event title"
            name="title"
            value={values.title}
            onChange={handleChange}
            error={errors.title}
            placeholder="e.g. AI & The Future of Software"
            autoFocus={isNew}
          />
          <FormField
            as="select"
            label="Category"
            name="categoryId"
            value={values.categoryId}
            onChange={handleChange}
            error={errors.categoryId}
          >
            <option value="">Choose a category</option>
            {categoryOptions.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </FormField>
        </div>

        <FormField
          as="textarea"
          label="Description"
          name="description"
          value={values.description}
          onChange={handleChange}
          error={errors.description}
          placeholder="What will attendees see and learn?"
        />

        <div className="form-row">
          <FormField
            as="select"
            label="Venue"
            name="venueId"
            value={values.venueId}
            onChange={handleChange}
            error={errors.venueId}
          >
            <option value="">Choose a venue</option>
            {venues.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} — {item.city} ({item.maxCapacity} seats)
              </option>
            ))}
          </FormField>
          <FormField
            label="Capacity"
            name="capacity"
            type="number"
            min="1"
            step="1"
            value={values.capacity}
            onChange={handleChange}
            error={errors.capacity}
            placeholder="e.g. 100"
            help={
              venue
                ? `At most ${venue.maxCapacity} seats at ${venue.name}.`
                : undefined
            }
          />
        </div>

        <div className="form-row">
          <FormField
            label="Start date & time"
            name="startTime"
            type="datetime-local"
            value={values.startTime}
            onChange={handleChange}
            error={errors.startTime}
          />
          <FormField
            label="End date & time"
            name="endTime"
            type="datetime-local"
            value={values.endTime}
            onChange={handleChange}
            error={errors.endTime}
          />
        </div>

        <div className="form-row">
          <FormField
            label="Price ($)"
            name="price"
            type="number"
            min="0"
            step="0.01"
            value={values.price}
            onChange={handleChange}
            error={errors.price}
            help="Use 0 for a free event."
          />
        </div>
      </section>

      <PublishCheckCard
        checks={checks}
        isNew={isNew}
        isDraft={event?.status === EventStatus.DRAFT}
        submitting={submitting}
        onSaveDraft={save("draft")}
        onPublish={save("publish")}
        onSaveChanges={save("save")}
        onCancelEvent={onCancelEvent}
      />
    </form>
  );
};

export default EventForm;

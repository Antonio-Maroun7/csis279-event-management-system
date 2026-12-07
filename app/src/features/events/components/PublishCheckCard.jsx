import Button from "../../../shared/components/ui/Button";

/**
 * Side card of the event form: a live checklist + the save buttons.
 * @param {Object} props
 * @param {Array<{ label: string, done: boolean }>} props.checks the checklist
 * @param {boolean} props.isNew true when creating (no event yet)
 * @param {boolean} props.isDraft true when editing a draft
 * @param {boolean} props.submitting true while a save runs (buttons disabled)
 * @param {(e: Event) => void} props.onSaveDraft submits the form as a draft
 * @param {(e: Event) => void} props.onPublish submits the form and publishes
 * @param {(e: Event) => void} props.onSaveChanges submits the form without publishing
 * @param {() => void} props.onCancelEvent opens the cancel dialog
 * @returns {JSX.Element}
 */
const PublishCheckCard = ({
  checks,
  isNew,
  isDraft,
  submitting,
  onSaveDraft,
  onPublish,
  onSaveChanges,
  onCancelEvent,
}) => {
  const ready = checks.every((check) => check.done);

  return (
    <aside className="card card-pad sticky-card">
      <div className="eyebrow">PUBLISH CHECK</div>
      <h3 className="card-title mt-2">Ready to go live?</h3>
      <p className="subtitle">
        Event capacity must not exceed the selected venue capacity, and the end
        time must be after the start time.
      </p>

      <ul className="check-list">
        {checks.map((check) => (
          <li key={check.label} className={check.done ? "done" : ""}>
            {check.label}
          </li>
        ))}
      </ul>

      {ready && (
        <div className="notice notice-success mt-3">
          ✓ Required information is complete.
        </div>
      )}

      {isNew || isDraft ? (
        <>
          <Button
            full
            className="mt-4"
            loading={submitting}
            onClick={onPublish}
          >
            Publish event
          </Button>
          <Button
            variant="ghost"
            full
            className="mt-2"
            disabled={submitting}
            onClick={isNew ? onSaveDraft : onSaveChanges}
          >
            {isNew ? "Save draft" : "Save draft changes"}
          </Button>
        </>
      ) : (
        <Button
          full
          className="mt-4"
          loading={submitting}
          onClick={onSaveChanges}
        >
          Save changes
        </Button>
      )}

      {!isNew && (
        <Button
          variant="danger"
          full
          className="mt-2"
          disabled={submitting}
          onClick={onCancelEvent}
        >
          Cancel event…
        </Button>
      )}
    </aside>
  );
};

export default PublishCheckCard;

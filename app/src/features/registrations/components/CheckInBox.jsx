import { useState } from "react";
import Alert from "../../../shared/components/ui/Alert";
import Button from "../../../shared/components/ui/Button";

/**
 * "Check in by ticket code" box: the code is trimmed and uppercased before
 * it is sent. The API's message (unknown code, "... was already checked in",
 * "This registration was cancelled"...) is shown inside the box.
 * @param {Object} props
 * @param {(ticketCode: string) => Promise<void>} props.onCheckIn sends the code;
 *   it throws the API's error when the check-in is refused
 * @param {boolean} props.busy true while a check-in runs (input and button disabled)
 * @returns {JSX.Element}
 */
const CheckInBox = ({ onCheckIn, busy }) => {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");

  /**
   * Sends the typed code; clears the box on success, keeps the code on failure.
   * @param {Event} event the form submit
   * @returns {Promise<void>}
   */
  const handleSubmit = async (event) => {
    event.preventDefault();
    const ticketCode = code.trim().toUpperCase();

    if (!ticketCode) {
      setError("Type the ticket code first");
      return;
    }

    setError("");
    try {
      await onCheckIn(ticketCode);
      setCode("");
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <form className="card card-pad check-in-box" onSubmit={handleSubmit}>
      <div>
        <h3 className="card-title">Check in by ticket code</h3>
        <p className="subtitle">Type or scan the code shown on the ticket.</p>
      </div>
      <div className="check-in-row">
        <input
          className={`input ticket-input ${error ? "is-invalid" : ""}`}
          value={code}
          onChange={(event) => {
            setCode(event.target.value);
            setError("");
          }}
          placeholder="EVT-XXXXXXX"
          aria-label="Ticket code"
          autoComplete="off"
          disabled={busy}
        />
        <Button type="submit" loading={busy}>
          Check in
        </Button>
      </div>
      <Alert variant="danger">{error}</Alert>
    </form>
  );
};

export default CheckInBox;

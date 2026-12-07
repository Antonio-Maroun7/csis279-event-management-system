/**
 * What the door check-in page shows after a scan (face, QR or ticket code).
 */

/**
 * Turns the answer of a check-in (by face, QR or code) into what the door shows.
 * @param {{ message: string, similarity?: number }|null} result the success answer
 * @param {{ message: string, code?: string }|null} error the ApiError of a refusal
 * @returns {{ tone: "success"|"warning"|"danger", title: string, detail: string }|null}
 */
export const describeScan = (result, error) => {
  if (result) {
    return {
      tone: "success",
      title: result.message,
      detail:
        result.similarity != null
          ? `Face similarity ${result.similarity.toFixed(1)}%`
          : "Ticket accepted",
    };
  }
  if (!error) return null;
  if (error.code === "CONFLICT") {
    return {
      tone: "warning",
      title: error.message,
      detail: "Nothing was changed.",
    };
  }
  if (error.code === "SERVICE_UNAVAILABLE") {
    return {
      tone: "danger",
      title: "Face recognition is not available right now",
      detail: "Use the ticket code (or its QR code) below.",
    };
  }
  return {
    tone: "danger",
    title: error.message,
    detail:
      error.code === "NOT_FOUND"
        ? "Not a confirmed attendee of this event: ask for the ticket."
        : "Try again, or use the ticket code.",
  };
};

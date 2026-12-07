import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import ScanResultCard from "./components/ScanResultCard";
import { describeScan } from "./scanResult";

describe("describeScan (what the door shows)", () => {
  it("a face check-in: green, with the similarity", () => {
    expect(
      describeScan(
        { message: "Sara Haddad checked in", similarity: 94.56 },
        null,
      ),
    ).toEqual({
      tone: "success",
      title: "Sara Haddad checked in",
      detail: "Face similarity 94.6%",
    });
  });

  it("a ticket code check-in: green, 'Ticket accepted'", () => {
    expect(
      describeScan({ message: "Sara Haddad checked in" }, null).detail,
    ).toBe("Ticket accepted");
  });

  it("CONFLICT (already checked in, lookalikes): yellow", () => {
    expect(
      describeScan(null, {
        code: "CONFLICT",
        message: "Sara Haddad was already checked in",
      }),
    ).toMatchObject({
      tone: "warning",
      title: "Sara Haddad was already checked in",
    });
  });

  it("NOT_FOUND: red, ask for the ticket", () => {
    expect(
      describeScan(null, {
        code: "NOT_FOUND",
        message: "No registered attendee matches",
      }),
    ).toMatchObject({
      tone: "danger",
      detail: "Not a confirmed attendee of this event: ask for the ticket.",
    });
  });

  it("SERVICE_UNAVAILABLE: red, use the ticket code", () => {
    expect(
      describeScan(null, { code: "SERVICE_UNAVAILABLE", message: "down" }),
    ).toMatchObject({
      tone: "danger",
      title: "Face recognition is not available right now",
    });
  });

  it("nothing yet: null", () => {
    expect(describeScan(null, null)).toBeNull();
  });
});

describe("ScanResultCard", () => {
  it("announces a success as a status, a refusal as an alert", () => {
    const { rerender } = render(
      <ScanResultCard
        scan={describeScan({ message: "Sara checked in" }, null)}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Sara checked in");

    rerender(
      <ScanResultCard
        scan={describeScan(null, { code: "NOT_FOUND", message: "No match" })}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("No match");
  });

  it("renders nothing before the first scan", () => {
    const { container } = render(<ScanResultCard scan={null} />);
    expect(container).toBeEmptyDOMElement();
  });
});

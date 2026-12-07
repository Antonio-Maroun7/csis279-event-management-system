import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithStore } from "../../../test/renderWithStore";
import * as registrationService from "../services/registrationService";
import RegistrationBox from "./RegistrationBox";

vi.mock("../services/registrationService");
// the QR code image is generated asynchronously: not what these tests are about
vi.mock("../../../shared/components/ui/QrCode", () => ({
  default: ({ value }) => <img alt={`QR code of ticket ${value}`} />,
}));

const ATTENDEE = { id: 4, permissions: ["registrations:create"] };

/**
 * @param {Object} [changes] what differs from an open event with seats
 * @returns {Object} an event as the details page has it
 */
const eventWith = (changes = {}) => ({
  id: 7,
  title: "Meetup",
  status: "PUBLISHED",
  startTime: new Date(Date.now() + 7 * 86_400_000).toISOString(),
  seatsLeft: 10,
  venue: { name: "Hall", city: "Koura" },
  ...changes,
});

describe("RegistrationBox", () => {
  beforeEach(() => vi.resetAllMocks());

  it("visitor: 'Sign in to register' links to /login, and no request needs a token", () => {
    renderWithStore(<RegistrationBox event={eventWith()} />, { user: null });
    expect(
      screen.getByRole("link", { name: "Sign in to register" }),
    ).toHaveAttribute("href", "/login");
    expect(registrationService.getMyRegistration).not.toHaveBeenCalled();
  });

  it("visitor on a sold-out event: a disabled 'Sold out' button", () => {
    renderWithStore(<RegistrationBox event={eventWith({ seatsLeft: 0 })} />, {
      user: null,
    });
    expect(screen.getByRole("button", { name: "Sold out" })).toBeDisabled();
  });

  it("attendee not registered: 'Register now' registers and shows the ticket", async () => {
    registrationService.getMyRegistration.mockResolvedValue(null);
    registrationService.registerForEvent.mockResolvedValue({
      id: 5,
      ticket: { code: "EVT-AAAAAAA", checkedInAt: null },
    });
    renderWithStore(<RegistrationBox event={eventWith()} />, {
      user: ATTENDEE,
    });

    await userEvent.click(
      await screen.findByRole("button", { name: "Register now" }),
    );

    expect(registrationService.registerForEvent).toHaveBeenCalledWith(7);
    expect(await screen.findByText("EVT-AAAAAAA")).toBeInTheDocument();
    expect(
      screen.getByAltText("QR code of ticket EVT-AAAAAAA"),
    ).toBeInTheDocument();
  });

  it("attendee already registered: the ticket code and 'Cancel registration'", async () => {
    registrationService.getMyRegistration.mockResolvedValue({
      id: 5,
      ticket: { code: "EVT-BBBBBBB", checkedInAt: null },
    });
    renderWithStore(<RegistrationBox event={eventWith()} />, {
      user: ATTENDEE,
    });
    expect(await screen.findByText("EVT-BBBBBBB")).toBeInTheDocument();
    expect(screen.getByText(/You're registered/)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Cancel registration" }),
    ).toBeEnabled();
  });

  it("attendee on a sold-out event: 'Sold out', disabled", async () => {
    registrationService.getMyRegistration.mockResolvedValue(null);
    renderWithStore(<RegistrationBox event={eventWith({ seatsLeft: 0 })} />, {
      user: ATTENDEE,
    });
    expect(
      await screen.findByRole("button", { name: "Sold out" }),
    ).toBeDisabled();
  });

  it("the server's CONFLICT message is shown in the box", async () => {
    registrationService.getMyRegistration.mockResolvedValue(null);
    registrationService.registerForEvent.mockRejectedValue(
      Object.assign(new Error("This event is sold out"), { code: "CONFLICT" }),
    );
    renderWithStore(<RegistrationBox event={eventWith()} />, {
      user: ATTENDEE,
    });
    await userEvent.click(
      await screen.findByRole("button", { name: "Register now" }),
    );
    await waitFor(() =>
      expect(screen.getByText("This event is sold out")).toBeInTheDocument(),
    );
  });

  it("a user who cannot register (organizer) sees nothing", () => {
    const { container } = renderWithStore(
      <RegistrationBox event={eventWith()} />,
      {
        user: { id: 3, permissions: ["events:create"] },
      },
    );
    expect(container).toBeEmptyDOMElement();
  });
});

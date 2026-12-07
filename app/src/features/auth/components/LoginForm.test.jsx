import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import ApiError from "../../../shared/api/ApiError";
import { lockMinutes } from "../useLoginLock";
import LoginForm from "./LoginForm";

const LOCK_MESSAGE =
  "Too many failed sign-in attempts. Please try again in 15 minutes.";

/**
 * @param {Object} props the props of LoginForm
 * @returns {Object} Testing Library's result
 */
const renderForm = (props) =>
  render(
    <MemoryRouter>
      <LoginForm {...props} />
    </MemoryRouter>,
  );

describe("LoginForm (per-email lockout)", () => {
  it("shows the lock message, keeps the email and disables Sign in for that email only", async () => {
    const user = userEvent.setup();
    const onSubmit = vi
      .fn()
      .mockRejectedValue(
        new ApiError(LOCK_MESSAGE, 200, {}, "TOO_MANY_REQUESTS"),
      );
    renderForm({ onSubmit });

    await user.type(screen.getByLabelText("Email address"), "maya@x.com");
    await user.type(screen.getByLabelText("Password"), "Right12345");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(LOCK_MESSAGE);
    expect(screen.getByLabelText("Email address")).toHaveValue("maya@x.com");
    expect(screen.getByRole("button", { name: "Sign in" })).toBeDisabled();
    expect(
      screen.getByText(/Sign-in is paused for this email/),
    ).toBeInTheDocument();

    // another email: the API decides, the button works again
    await user.clear(screen.getByLabelText("Email address"));
    await user.type(screen.getByLabelText("Email address"), "other@x.com");
    expect(screen.getByRole("button", { name: "Sign in" })).toBeEnabled();
  });

  it("a wrong password only shows the message: the button stays enabled", async () => {
    const user = userEvent.setup();
    const onSubmit = vi
      .fn()
      .mockRejectedValue(
        new ApiError("Invalid email or password", 200, {}, "UNAUTHENTICATED"),
      );
    renderForm({ onSubmit });

    await user.type(screen.getByLabelText("Email address"), "maya@x.com");
    await user.type(screen.getByLabelText("Password"), "Wrong12345");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Invalid email or password",
    );
    expect(screen.getByRole("button", { name: "Sign in" })).toBeEnabled();
  });

  it("'Sign in with face' carries the typed email", async () => {
    const user = userEvent.setup();
    const onUseFace = vi.fn();
    renderForm({ onSubmit: vi.fn(), onUseFace });

    await user.type(screen.getByLabelText("Email address"), "maya@x.com");
    await user.click(screen.getByRole("button", { name: "Sign in with face" }));
    expect(onUseFace).toHaveBeenCalledWith("maya@x.com");
  });

  it("lockMinutes reads the wait from the API's message", () => {
    expect(lockMinutes(LOCK_MESSAGE)).toBe(15);
    expect(lockMinutes("... Please try again in 1 minute.")).toBe(1);
    expect(lockMinutes("Too many attempts. Please wait a minute")).toBe(1);
  });
});

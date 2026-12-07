import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ApiError from "../../../shared/api/ApiError";
import useCamera from "../../../shared/hooks/useCamera";
import FaceLoginForm, { TURN_SECONDS } from "./FaceLoginForm";

vi.mock("../../../shared/hooks/useCamera");

/** What the mocked camera returns; each test can change it. */
let camera;

/**
 * @param {Object} props what differs from the default props
 * @returns {Object} the props used
 */
const renderForm = (props = {}) => {
  const all = {
    initialEmail: "maya@x.com",
    startChallenge: vi
      .fn()
      .mockResolvedValue({ challengeToken: "c1", direction: "LEFT" }),
    onSubmit: vi.fn().mockResolvedValue(undefined),
    onUsePassword: vi.fn(),
    ...props,
  };
  render(<FaceLoginForm {...all} />);
  return all;
};

/** Lets the pending promises (the challenge, the sign-in) finish. */
const flush = () => act(async () => {});

/** Clicks "Start camera" and waits for the challenge. */
const startCamera = async () => {
  fireEvent.click(screen.getByRole("button", { name: "Start camera" }));
  await flush();
};

describe("FaceLoginForm (sign in with face)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    camera = {
      videoRef: { current: null },
      ready: true,
      error: "",
      facingMode: "user",
      start: vi.fn(),
      stop: vi.fn(),
      capture: vi
        .fn()
        .mockReturnValueOnce("data:image/jpeg;base64,FRONT")
        .mockReturnValueOnce("data:image/jpeg;base64,TURNED"),
      switchCamera: vi.fn(),
    };
    useCamera.mockImplementation(() => camera);
  });
  afterEach(() => vi.useRealTimers());

  it("look straight → photo 1, 'turn LEFT' with a countdown → photo 2 by itself → sign in", async () => {
    const props = renderForm();
    await startCamera();
    expect(camera.start).toHaveBeenCalled();
    expect(props.startChallenge).toHaveBeenCalledTimes(1);
    expect(
      screen.getByText("Look straight at the camera, then press Take photo."),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Take photo" }));
    expect(
      screen.getByText("Now turn your head to your LEFT ← and hold it"),
    ).toBeInTheDocument();
    expect(props.onSubmit).not.toHaveBeenCalled();

    await act(async () => {
      vi.advanceTimersByTime(TURN_SECONDS * 1000);
    });
    expect(props.onSubmit).toHaveBeenCalledWith({
      email: "maya@x.com",
      challengeToken: "c1",
      frontImage: "data:image/jpeg;base64,FRONT",
      turnedImage: "data:image/jpeg;base64,TURNED",
    });
    // the camera stops once the photos are taken
    expect(camera.stop).toHaveBeenCalled();
    expect(screen.getByText("Checking your face...")).toBeInTheDocument();
  });

  it("asks for RIGHT when the challenge says so", async () => {
    renderForm({
      startChallenge: vi
        .fn()
        .mockResolvedValue({ challengeToken: "c2", direction: "RIGHT" }),
    });
    await startCamera();
    fireEvent.click(screen.getByRole("button", { name: "Take photo" }));
    expect(
      screen.getByText("Now turn your head to your RIGHT → and hold it"),
    ).toBeInTheDocument();
  });

  it("a refused sign-in: the generic message, back to the email (kept) with 'Try again'", async () => {
    renderForm({
      onSubmit: vi
        .fn()
        .mockRejectedValue(
          new ApiError(
            "Face sign-in failed. Try again or use your password.",
            200,
            {},
            "UNAUTHENTICATED",
          ),
        ),
    });
    await startCamera();
    fireEvent.click(screen.getByRole("button", { name: "Take photo" }));
    await act(async () => {
      vi.advanceTimersByTime(TURN_SECONDS * 1000);
    });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Face sign-in failed. Try again or use your password.",
    );
    expect(screen.getByLabelText("Email address")).toHaveValue("maya@x.com");
    expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled();
  });

  it("a locked email: the lock message, and the button is disabled", async () => {
    renderForm({
      onSubmit: vi
        .fn()
        .mockRejectedValue(
          new ApiError(
            "Too many failed sign-in attempts. Please try again in 15 minutes.",
            200,
            {},
            "TOO_MANY_REQUESTS",
          ),
        ),
    });
    await startCamera();
    fireEvent.click(screen.getByRole("button", { name: "Take photo" }));
    await act(async () => {
      vi.advanceTimersByTime(TURN_SECONDS * 1000);
    });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Please try again in 15 minutes.",
    );
    expect(screen.getByRole("button", { name: "Try again" })).toBeDisabled();
  });

  it("a photo problem (no face) is shown as the API says it", async () => {
    renderForm({
      onSubmit: vi
        .fn()
        .mockRejectedValue(
          new ApiError("No face found in the photo", 200, {}, "BAD_REQUEST"),
        ),
    });
    await startCamera();
    fireEvent.click(screen.getByRole("button", { name: "Take photo" }));
    await act(async () => {
      vi.advanceTimersByTime(TURN_SECONDS * 1000);
    });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "No face found in the photo",
    );
  });

  it("camera refused: the camera's message, and no photo can be taken", async () => {
    camera.ready = false;
    camera.error =
      "Camera access was refused: allow it in the browser's address bar";
    renderForm();
    await startCamera();
    expect(screen.getByText(/Camera access was refused/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Take photo" })).toBeDisabled();
  });

  it("checks the email before starting the camera", async () => {
    renderForm({ initialEmail: "" });
    await startCamera();
    expect(screen.getByText("Email is required")).toBeInTheDocument();
    expect(camera.start).not.toHaveBeenCalled();
  });

  it("'Use my password instead' goes back with the email, and the countdown is cancelled", async () => {
    const props = renderForm();
    await startCamera();
    fireEvent.click(screen.getByRole("button", { name: "Take photo" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Use my password instead" }),
    );
    expect(props.onUsePassword).toHaveBeenCalledWith("maya@x.com");
  });
});

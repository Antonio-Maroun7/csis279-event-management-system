import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderWithStore } from "../../../test/renderWithStore";
import FaceSignInCard from "./FaceSignInCard";

const PROFILE = { faceLoginEnabled: false, faceLoginEnabledAt: null };

describe("FaceSignInCard (Security settings)", () => {
  it("no face enrolled: links to face check-in, no switch", () => {
    renderWithStore(
      <FaceSignInCard profile={null} loading={false} saving={false} />,
    );
    expect(
      screen.getByRole("link", { name: "Set up face check-in" }),
    ).toHaveAttribute("href", "/face-check-in");
    expect(
      screen.queryByRole("button", { name: "Turn on" }),
    ).not.toBeInTheDocument();
  });

  it("turning it on needs the password; the API's error stays in the dialog", async () => {
    const user = userEvent.setup();
    const onEnable = vi
      .fn()
      .mockRejectedValueOnce(new Error("Your password is not correct"))
      .mockResolvedValueOnce(undefined);
    renderWithStore(
      <FaceSignInCard
        profile={PROFILE}
        loading={false}
        saving={false}
        onEnable={onEnable}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Turn on" }));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("Enter your current password");

    // empty: refused before the API
    await user.click(within(dialog).getByRole("button", { name: "Turn on" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Enter your password.");
    expect(onEnable).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText("Current password"), "Wrong12345");
    await user.click(within(dialog).getByRole("button", { name: "Turn on" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Your password is not correct",
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await user.clear(screen.getByLabelText("Current password"));
    await user.type(screen.getByLabelText("Current password"), "Right12345");
    await user.click(within(dialog).getByRole("button", { name: "Turn on" }));
    expect(onEnable).toHaveBeenLastCalledWith("Right12345");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("on: shows since when, and turning it off asks no password", async () => {
    const user = userEvent.setup();
    const onDisable = vi.fn().mockResolvedValue(undefined);
    renderWithStore(
      <FaceSignInCard
        profile={{
          faceLoginEnabled: true,
          faceLoginEnabledAt: "2026-12-01T10:00:00Z",
        }}
        loading={false}
        saving={false}
        onDisable={onDisable}
      />,
    );
    expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent(
      /^On since/,
    );
    await user.click(screen.getByRole("button", { name: "Turn off" }));
    expect(onDisable).toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

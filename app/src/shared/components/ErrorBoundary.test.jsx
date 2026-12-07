import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ErrorBoundary from "./ErrorBoundary";

/**
 * A page that crashes while rendering.
 * @returns {never}
 */
const Broken = () => {
  throw new Error("boom");
};

describe("ErrorBoundary", () => {
  afterEach(() => vi.restoreAllMocks());

  it("shows the page when nothing goes wrong", () => {
    render(
      <ErrorBoundary>
        <p>All good</p>
      </ErrorBoundary>,
    );
    expect(screen.getByText("All good")).toBeInTheDocument();
  });

  it("replaces a crashed page by 'Something went wrong' with reload / go home", () => {
    // React and the boundary log the error: keep the test output clean
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <ErrorBoundary>
        <Broken />
      </ErrorBoundary>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong");
    expect(
      screen.getByRole("button", { name: "Reload the page" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go home" })).toHaveAttribute(
      "href",
      "/",
    );
  });

  it("a new key (another page) starts again without the error", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { rerender } = render(
      <ErrorBoundary key="/broken">
        <Broken />
      </ErrorBoundary>,
    );
    rerender(
      <ErrorBoundary key="/events">
        <p>Events page</p>
      </ErrorBoundary>,
    );
    expect(screen.getByText("Events page")).toBeInTheDocument();
  });
});

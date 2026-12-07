import { describe, expect, it } from "vitest";
import { formatDay, niceMax } from "./chartMath";

describe("niceMax (top of the y axis)", () => {
  it("is at least 4, so a quiet month still has readable ticks", () => {
    expect(niceMax(0)).toBe(4);
    expect(niceMax(3)).toBe(4);
  });

  it("rounds up to 1, 2, 5 or 10 × a power of ten", () => {
    expect(niceMax(7)).toBe(10);
    expect(niceMax(13)).toBe(20);
    expect(niceMax(42)).toBe(50);
    expect(niceMax(100)).toBe(100);
    expect(niceMax(101)).toBe(200);
  });
});

describe("formatDay", () => {
  it("shows a calendar day without any time-zone shift", () => {
    expect(formatDay("2026-12-07")).toBe("7 Dec");
    expect(formatDay("2027-01-01")).toBe("1 Jan");
  });
});

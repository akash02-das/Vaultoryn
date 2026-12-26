import { describe, expect, it } from "vitest";
import { previousRange, savingsRate, spanDays } from "@/modules/reports/ranges";

describe("the period to compare with", () => {
  it.each([
    ["a whole month", "2027-03-01", "2027-03-31", "2027-02-01", "2027-02-28"],
    ["a whole quarter", "2027-04-01", "2027-06-30", "2027-01-01", "2027-03-31"],
    ["a year", "2027-01-01", "2027-12-31", "2026-01-01", "2026-12-31"],
    ["a month so far", "2027-02-01", "2027-02-10", "2027-01-01", "2027-01-10"],
    ["a month longer than the last", "2027-03-01", "2027-03-30", "2027-02-01", "2027-02-28"],
    ["a year so far", "2027-01-01", "2027-03-15", "2026-10-01", "2026-12-15"],
    ["any other days", "2027-03-10", "2027-03-16", "2027-03-03", "2027-03-09"],
  ])("for %s", (_, from, to, previousFrom, previousTo) => {
    expect(previousRange(from, to)).toEqual({ from: previousFrom, to: previousTo });
  });

  it("counts both ends", () => {
    expect(spanDays("2027-01-01", "2027-01-31")).toBe(31);
  });
});

describe("savings rate", () => {
  it("is the share of income kept, to the nearest whole per cent", () => {
    expect(savingsRate(1000n, 250n)).toBe(75);
    expect(savingsRate(1000n, 0n)).toBe(100);
    expect(savingsRate(3n, 1n)).toBe(67);
    expect(savingsRate(1000n, 1500n)).toBe(-50);
    expect(savingsRate(0n, 500n)).toBeNull();
    expect(savingsRate(-10n, 0n)).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { daysBetween, monthOf, periodOf, shiftMonth } from "@/modules/budgets/periods";

describe("budget months", () => {
  it("is the calendar month when it starts on the 1st", () => {
    expect(periodOf("2027-02", 1)).toEqual({ from: "2027-02-01", to: "2027-02-28" });
    expect(periodOf("2028-02", 1).to).toBe("2028-02-29");
    expect(periodOf("2027-12", 1).to).toBe("2027-12-31");
  });

  it("runs from the start day to the day before the next one", () => {
    expect(periodOf("2027-01", 25)).toEqual({ from: "2027-01-25", to: "2027-02-24" });
    expect(periodOf("2027-12", 28)).toEqual({ from: "2027-12-28", to: "2028-01-27" });
  });

  it("finds the month a date belongs to", () => {
    expect(monthOf("2027-01-25", 25)).toBe("2027-01");
    expect(monthOf("2027-01-24", 25)).toBe("2026-12");
    expect(monthOf("2027-03-01", 1)).toBe("2027-03");
  });

  it("counts months and days", () => {
    expect(shiftMonth("2027-01", -1)).toBe("2026-12");
    expect(daysBetween("2027-01-25", "2027-02-24")).toBe(31);
    expect(daysBetween("2027-01-25", "2027-01-25")).toBe(1);
  });
});

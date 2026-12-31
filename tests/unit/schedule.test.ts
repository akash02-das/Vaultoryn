import { describe, expect, it } from "vitest";
import { dueDates, isDue, type Schedule } from "@/modules/recurring/schedule";

const rule = (changes: Partial<Schedule>): Schedule => ({
  frequency: "monthly",
  interval: 1,
  startDate: "2027-01-15",
  endDate: null,
  ...changes,
});

describe("recurring schedule", () => {
  it("counts days and weeks, with intervals", () => {
    const daily = rule({ frequency: "daily", startDate: "2027-12-30" });
    expect(dueDates(daily, "2027-12-30", "2028-01-02")).toEqual([
      "2027-12-30",
      "2027-12-31",
      "2028-01-01",
      "2028-01-02",
    ]);
    const fortnightly = rule({ frequency: "weekly", interval: 2, startDate: "2027-01-01" });
    expect(dueDates(fortnightly, "2027-01-01", "2027-02-01")).toEqual([
      "2027-01-01",
      "2027-01-15",
      "2027-01-29",
    ]);
  });

  it("uses the last day of a shorter month, then returns to the start's day", () => {
    const monthEnd = rule({ startDate: "2027-01-31" });
    expect(dueDates(monthEnd, "2027-01-01", "2027-05-31")).toEqual([
      "2027-01-31",
      "2027-02-28",
      "2027-03-31",
      "2027-04-30",
      "2027-05-31",
    ]);
    expect(isDue(monthEnd, "2028-02-29")).toBe(true);
    expect(isDue(monthEnd, "2028-02-28")).toBe(false);
  });

  it("handles quarters and leap days", () => {
    const quarterly = rule({ interval: 3, startDate: "2027-11-30" });
    expect(dueDates(quarterly, "2027-11-01", "2028-06-30")).toEqual([
      "2027-11-30",
      "2028-02-29",
      "2028-05-30",
    ]);
    const leapDay = rule({ frequency: "yearly", startDate: "2028-02-29" });
    expect(dueDates(leapDay, "2028-01-01", "2032-12-31")).toEqual([
      "2028-02-29",
      "2029-02-28",
      "2030-02-28",
      "2031-02-28",
      "2032-02-29",
    ]);
  });

  it("stops at the end date and starts no earlier than the start date", () => {
    const ending = rule({ endDate: "2027-03-15" });
    expect(dueDates(ending, "2026-01-01", "2027-12-31")).toEqual([
      "2027-01-15",
      "2027-02-15",
      "2027-03-15",
    ]);
    expect(isDue(ending, "2027-04-15")).toBe(false);
    expect(isDue(ending, "2026-12-15")).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { monthsLeft, plan } from "@/modules/goals/plan";

const base = {
  target: 120_000n,
  saved: 0n,
  savedBefore: 0n,
  targetDate: "2027-12-31",
  today: "2027-01-15",
  startDay: 1,
};

describe("savings goal plan", () => {
  it("counts budget months, this one and the target's included", () => {
    expect(monthsLeft("2027-01-15", "2027-12-31", 1)).toBe(12);
    expect(monthsLeft("2027-01-15", "2027-01-20", 1)).toBe(1);
    // With months starting on the 25th, 15 January is still in December's.
    expect(monthsLeft("2027-01-15", "2027-01-25", 25)).toBe(2);
    expect(monthsLeft("2027-03-01", "2027-01-01", 1)).toBe(1);
  });

  it("rounds the monthly figure up so that it is always enough", () => {
    expect(plan(base)).toMatchObject({ monthly: 10_000n, stillThisMonth: 10_000n, percent: 0 });
    expect(plan({ ...base, target: 100_000n }).monthly).toBe(8_334n);
  });

  it("holds the monthly figure still while this month's saving is made", () => {
    const paid = plan({ ...base, saved: 4_000n });
    expect(paid).toMatchObject({
      monthly: 10_000n,
      addedThisMonth: 4_000n,
      stillThisMonth: 6_000n,
    });
    expect(plan({ ...base, saved: 15_000n }).stillThisMonth).toBe(0n);
    // Money taken out this month has to be put back as well.
    expect(plan({ ...base, saved: 5_000n, savedBefore: 8_000n })).toMatchObject({
      addedThisMonth: -3_000n,
      stillThisMonth: 12_334n,
    });
  });

  it("knows when it is reached, overdue or has no date", () => {
    expect(plan({ ...base, saved: 150_000n })).toMatchObject({
      status: "reached",
      percent: 125,
      remaining: 0n,
      monthly: null,
    });
    expect(plan({ ...base, targetDate: "2027-01-10" })).toMatchObject({
      status: "overdue",
      monthly: 120_000n,
    });
    expect(plan({ ...base, targetDate: null })).toMatchObject({
      status: "active",
      monthly: null,
      stillThisMonth: null,
    });
    expect(plan({ ...base, saved: -500n })).toMatchObject({ percent: 0, remaining: 120_500n });
  });
});

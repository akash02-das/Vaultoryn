/** How much to set aside, from a target, what is saved and the time left. */
import { monthOf } from "@/modules/budgets/periods";

/** Budget months from the one `today` is in to the one the target date is in, counting both. */
export function monthsLeft(today: string, targetDate: string, startDay: number) {
  const index = (date: string) => {
    const [year, month] = monthOf(date, startDay).split("-").map(Number);
    return year! * 12 + month!;
  };
  return Math.max(1, index(targetDate) - index(today) + 1);
}

export type Plan = {
  status: "reached" | "overdue" | "active";
  remaining: bigint;
  percent: number;
  addedThisMonth: bigint;
  monthsLeft: number | null;
  /** Null without a target date. */
  monthly: bigint | null;
  stillThisMonth: bigint | null;
};

export function plan(input: {
  target: bigint;
  saved: bigint;
  /** Saved before this budget month, so that the monthly figure holds still during it. */
  savedBefore: bigint;
  targetDate: string | null;
  today: string;
  startDay: number;
}): Plan {
  const { target, saved, savedBefore, targetDate, today, startDay } = input;
  const atLeastZero = (value: bigint) => (value > 0n ? value : 0n);
  const reached = saved >= target;
  const addedThisMonth = saved - savedBefore;
  const months = targetDate === null || reached ? null : monthsLeft(today, targetDate, startDay);
  // Rounded up, so that paying it every month is always enough.
  const monthly =
    months === null
      ? null
      : (atLeastZero(target - savedBefore) + BigInt(months) - 1n) / BigInt(months);
  let still: bigint | null = null;
  if (monthly !== null) {
    const wanted = atLeastZero(monthly - addedThisMonth);
    const remaining = atLeastZero(target - saved);
    still = wanted < remaining ? wanted : remaining;
  }
  return {
    status: reached ? "reached" : targetDate !== null && targetDate < today ? "overdue" : "active",
    remaining: atLeastZero(target - saved),
    percent: Number((atLeastZero(saved) * 100n) / target),
    addedThisMonth,
    monthsLeft: months,
    monthly,
    stillThisMonth: still,
  };
}

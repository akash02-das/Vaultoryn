/** When a rule falls due. Dates are YYYY-MM-DD strings with no timezones. */
import { addDays, endOfMonth, shiftMonth } from "@/modules/reports/ranges";

export const FREQUENCIES = ["daily", "weekly", "monthly", "yearly"] as const;

export type Schedule = {
  frequency: (typeof FREQUENCIES)[number];
  /** Every how many days, weeks, months or years. */
  interval: number;
  startDate: string;
  /** The last date that can fall due, if the rule ends. */
  endDate: string | null;
};

/**
 * The due date `n` steps after the start. Always counted from the start date, never from the
 * date before, so a rule on the 31st returns to the 31st after a shorter month.
 */
function dueDate({ frequency, interval, startDate }: Schedule, n: number) {
  const step = n * interval;
  if (frequency === "daily") return addDays(startDate, step);
  if (frequency === "weekly") return addDays(startDate, step * 7);
  const month = shiftMonth(startDate.slice(0, 7), frequency === "yearly" ? step * 12 : step);
  const last = endOfMonth(month);
  const wanted = `${month}-${startDate.slice(8)}`;
  return wanted > last ? last : wanted;
}

/** Every due date from `from` to `to`, both included. */
export function dueDates(schedule: Schedule, from: string, to: string) {
  const until = schedule.endDate !== null && schedule.endDate < to ? schedule.endDate : to;
  const dates: string[] = [];
  for (let n = 0; ; n += 1) {
    const date = dueDate(schedule, n);
    if (date > until) return dates;
    if (date >= from) dates.push(date);
  }
}

export const isDue = (schedule: Schedule, date: string) =>
  dueDates(schedule, date, date).length === 1;

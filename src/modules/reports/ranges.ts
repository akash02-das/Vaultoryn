/** Date ranges, as YYYY-MM-DD strings with no timezones. */
const DAY = 86_400_000;
const time = (date: string) => Date.parse(`${date}T00:00:00Z`);
const iso = (value: number) => new Date(value).toISOString().slice(0, 10);

export const addDays = (date: string, days: number) => iso(time(date) + days * DAY);

/** Days from one date to another, counting both. */
export const spanDays = (from: string, to: string) => Math.round((time(to) - time(from)) / DAY) + 1;

/** "2026-03" moved by a number of months. */
export function shiftMonth(month: string, by: number) {
  const [year, index] = month.split("-").map(Number);
  return iso(Date.UTC(year!, index! - 1 + by, 1)).slice(0, 7);
}

export const endOfMonth = (month: string) => addDays(`${shiftMonth(month, 1)}-01`, -1);

/**
 * The period to compare with. Whole months compare with as many whole months before; a month so
 * far compares with the same days of the month before; anything else with as many days.
 */
export function previousRange(from: string, to: string) {
  if (from.endsWith("-01")) {
    const first = from.slice(0, 7);
    const last = to.slice(0, 7);
    let months = 1;
    while (shiftMonth(first, months - 1) < last) months += 1;
    const before = shiftMonth(first, -months);
    const lastBefore = shiftMonth(last, -months);
    const end = endOfMonth(lastBefore);
    const sameDay = `${lastBefore}-${to.slice(8)}`;
    return {
      from: `${before}-01`,
      to: to === endOfMonth(last) || sameDay > end ? end : sameDay,
    };
  }
  const days = spanDays(from, to);
  return { from: addDays(from, -days), to: addDays(from, -1) };
}

/** What was saved as a share of income, in whole per cent. Nothing earned has no rate. */
export function savingsRate(income: bigint, expense: bigint) {
  if (income <= 0n) return null;
  const hundredths = ((income - expense) * 1000n) / income;
  // Rounds halves away from zero.
  return Number((hundredths + (hundredths < 0n ? -5n : 5n)) / 10n);
}

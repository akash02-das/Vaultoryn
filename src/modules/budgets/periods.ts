/**
 * A budget month is named after the calendar month it starts in. With a start day of 25,
 * "2027-01" runs from 25 January to 24 February.
 */
const DAY = 86_400_000;
const iso = (time: number) => new Date(time).toISOString().slice(0, 10);

export function shiftMonth(month: string, by: number) {
  const [year, index] = month.split("-").map(Number);
  return iso(Date.UTC(year!, index! - 1 + by, 1)).slice(0, 7);
}

/** The first and last day of a budget month. */
export function periodOf(month: string, startDay: number) {
  const day = String(startDay).padStart(2, "0");
  const from = `${month}-${day}`;
  const to = iso(Date.parse(`${shiftMonth(month, 1)}-${day}T00:00:00Z`) - DAY);
  return { from, to };
}

/** The budget month a date falls in. */
export function monthOf(date: string, startDay: number) {
  const month = date.slice(0, 7);
  return Number(date.slice(8)) >= startDay ? month : shiftMonth(month, -1);
}

/** Days from one date to another, counting both. */
export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / DAY) + 1;

/** Today's calendar date, YYYY-MM-DD, as seen in the given timezone. */
export function todayIn(timezone: string, now = new Date()) {
  // en-CA formats dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(now);
}

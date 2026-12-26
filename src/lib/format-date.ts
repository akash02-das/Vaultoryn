/** "2026-02-01" as a local date, for calendar components. */
export function fromIsoDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year!, month! - 1, day);
}

export function toIsoDate(date: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

const format = (value: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...options }).format(
    new Date(`${value}T00:00:00Z`),
  );

export const formatDate = (value: string) => format(value, { dateStyle: "medium" });
export const formatDay = (value: string) => format(value, { day: "numeric", month: "short" });
/** Takes "2026-02". */
export const formatMonth = (value: string, long = false) =>
  format(`${value}-01`, long ? { month: "long", year: "numeric" } : { month: "short" });

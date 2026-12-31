import { formatDate } from "@/lib/format-date";
import type { FREQUENCIES } from "@/modules/recurring/schedule";

type Frequency = (typeof FREQUENCIES)[number];

export const UNITS: Record<Frequency, string> = {
  daily: "day",
  weekly: "week",
  monthly: "month",
  yearly: "year",
};

const ordinal = (n: number) => {
  const teens = n % 100 >= 11 && n % 100 <= 13;
  return `${n}${teens ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;
};

const inUtc = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...options }).format(
    new Date(`${date}T00:00:00Z`),
  );

/** "Every 2 weeks on Friday", "Every month on the 31st". */
export function describeSchedule(rule: {
  frequency: Frequency;
  interval: number;
  startDate: string;
  endDate: string | null;
}) {
  const unit = UNITS[rule.frequency];
  const every = rule.interval === 1 ? `Every ${unit}` : `Every ${rule.interval} ${unit}s`;
  const on = {
    daily: "",
    weekly: ` on ${inUtc(rule.startDate, { weekday: "long" })}`,
    monthly: ` on the ${ordinal(Number(rule.startDate.slice(8)))}`,
    yearly: ` on ${inUtc(rule.startDate, { day: "numeric", month: "long" })}`,
  }[rule.frequency];
  return `${every}${on}${rule.endDate ? `, until ${formatDate(rule.endDate)}` : ""}`;
}

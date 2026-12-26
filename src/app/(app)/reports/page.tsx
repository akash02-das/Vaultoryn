import type { Metadata } from "next";
import { ReportsView } from "@/components/reports/reports-view";
import { todayIn } from "@/lib/dates";
import { requireVault } from "@/lib/session";
import { monthOf, periodOf } from "@/modules/budgets/periods";
import { endOfMonth, shiftMonth } from "@/modules/reports/ranges";
import { periodQuerySchema } from "@/modules/reports/validation";

export const metadata: Metadata = { title: "Reports" };

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const { vault } = await requireVault();
  const today = todayIn(vault.timezone);
  const month = today.slice(0, 7);
  const last = shiftMonth(month, -1);
  const startDay = vault.monthStartDay;

  const presets = [
    { label: "This month", from: `${month}-01`, to: today },
    { label: "Last month", from: `${last}-01`, to: endOfMonth(last) },
    // Only worth offering when it differs from the calendar month.
    ...(startDay === 1
      ? []
      : [
          {
            label: "Budget month",
            from: periodOf(monthOf(today, startDay), startDay).from,
            to: today,
          },
        ]),
    { label: "Last 3 months", from: `${shiftMonth(month, -2)}-01`, to: today },
    { label: "This year", from: `${today.slice(0, 4)}-01-01`, to: today },
  ];

  const { from, to } = await searchParams;
  const asked = periodQuerySchema.safeParse({ from, to });
  const range =
    asked.success && asked.data.from && asked.data.to && asked.data.from <= asked.data.to
      ? { from: asked.data.from, to: asked.data.to }
      : presets[0]!;

  return (
    <ReportsView
      from={range.from}
      to={range.to}
      today={today}
      presets={presets}
      numberFormat={vault.numberFormat}
    />
  );
}

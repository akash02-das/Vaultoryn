"use client";

import { Area, AreaChart, Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip } from "@/components/ui/chart";
import { formatDate, formatDay, formatMonth } from "@/lib/format-date";
import type { CurrencyCode } from "@/lib/money/currencies";
import { formatMoney, fromDecimalString, type NumberFormat } from "@/lib/money/format";

type Money = { currency: CurrencyCode; numberFormat: NumberFormat };

/** Axis labels only. Exact figures are in the tooltip and the table. */
function short(value: number, numberFormat: NumberFormat) {
  const units: [number, string][] =
    numberFormat === "south_asian"
      ? [
          [1e7, "Cr"],
          [1e5, "L"],
          [1e3, "K"],
        ]
      : [
          [1e9, "B"],
          [1e6, "M"],
          [1e3, "K"],
        ];
  const [size, suffix] = units.find(([size]) => Math.abs(value) >= size) ?? [1, ""];
  return `${Math.round((value / size) * 10) / 10}${suffix}`;
}

const exact = (value: string, { currency, numberFormat }: Money) =>
  formatMoney(fromDecimalString(value), currency, { numberFormat });

function Tip({ title, rows }: { title: string; rows: [string, string, string][] }) {
  return (
    <div className="rounded-control border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-lg">
      <p className="mb-1 font-medium">{title}</p>
      {rows.map(([label, value, color]) => (
        <p key={label} className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span aria-hidden className="size-2 rounded-full" style={{ background: color }} />
            {label}
          </span>
          <span className="amount font-medium tabular-nums">{value}</span>
        </p>
      ))}
    </div>
  );
}

/** The same numbers as text, for anyone who cannot use the picture. */
function DataTable({ columns, rows }: { columns: string[]; rows: string[][] }) {
  return (
    <details className="text-sm">
      <summary className="w-fit text-muted-foreground hover:text-primary">View as table</summary>
      <div tabIndex={0} className="mt-2 max-h-56 overflow-auto">
        <table className="w-full tabular-nums">
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column} className="py-1 pr-3 text-left font-medium last:pr-0">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row[0]} className="border-t border-border">
                {row.map((cell, index) => (
                  // The first column says when; the rest are money.
                  <td key={index} className={`py-1 pr-3 last:pr-0 ${index ? "amount" : ""}`}>
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

const SERIES = {
  income: { label: "Income", color: "var(--chart-income)" },
  expense: { label: "Spending", color: "var(--chart-expense)" },
};

export function CashFlowChart({
  points,
  granularity,
  ...money
}: Money & {
  points: { date: string; income: string; expense: string }[];
  granularity: "day" | "month";
}) {
  const data = points.map((p) => ({
    ...p,
    in: Number(p.income),
    out: Number(p.expense),
  }));
  // A range of more than a year needs the year as well as the month.
  const years = new Set(points.map((p) => p.date.slice(0, 4))).size > 1;
  const tick = (date: string) =>
    granularity === "day"
      ? formatDay(date)
      : `${formatMonth(date.slice(0, 7))}${years ? ` ${date.slice(2, 4)}` : ""}`;
  const title = (date: string) =>
    granularity === "day" ? formatDate(date) : formatMonth(date.slice(0, 7), true);
  return (
    <>
      <ul aria-label="Legend" className="flex gap-4 text-xs text-muted-foreground">
        {Object.values(SERIES).map((series) => (
          <li key={series.label} className="flex items-center gap-1.5">
            <span
              aria-hidden
              className="size-2.5 rounded-sm"
              style={{ background: series.color }}
            />
            {series.label}
          </li>
        ))}
      </ul>
      <ChartContainer config={SERIES} className="aspect-auto h-60 w-full">
        <BarChart data={data} barGap={2} margin={{ left: 0, right: 0 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="date" tickFormatter={tick} tickLine={false} axisLine={false} />
          <YAxis
            width={44}
            tickFormatter={(v: number) => short(v, money.numberFormat)}
            tickLine={false}
            axisLine={false}
          />
          <ChartTooltip
            content={({ active, payload }) => {
              const row = active ? (payload?.[0]?.payload as (typeof data)[number]) : undefined;
              return row ? (
                <Tip
                  title={title(row.date)}
                  rows={[
                    ["Income", exact(row.income, money), SERIES.income.color],
                    ["Spending", exact(row.expense, money), SERIES.expense.color],
                  ]}
                />
              ) : null;
            }}
          />
          <Bar dataKey="in" fill="var(--color-income)" radius={[4, 4, 0, 0]} maxBarSize={22} />
          <Bar dataKey="out" fill="var(--color-expense)" radius={[4, 4, 0, 0]} maxBarSize={22} />
        </BarChart>
      </ChartContainer>
      <DataTable
        columns={[granularity === "day" ? "Day" : "Month", "Income", "Spending"]}
        rows={points.map((p) => [title(p.date), exact(p.income, money), exact(p.expense, money)])}
      />
    </>
  );
}

export function NetWorthChart({
  points,
  ...money
}: Money & { points: { date: string; amount: string }[] }) {
  const data = points.map((p) => ({ ...p, value: Number(p.amount) }));
  return (
    <>
      <ChartContainer
        config={{ value: { label: "Net worth", color: "var(--primary)" } }}
        className="aspect-auto h-60 w-full"
      >
        <AreaChart data={data} margin={{ left: 0, right: 8, top: 8 }}>
          <defs>
            <linearGradient id="net-worth" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.35} />
              <stop offset="100%" stopColor="var(--primary)" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} />
          <XAxis
            dataKey="date"
            tickFormatter={formatDay}
            minTickGap={48}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            width={44}
            // Always includes zero, so that a small change does not look like a large one.
            domain={[(min: number) => Math.min(0, min), "auto"]}
            tickFormatter={(v: number) => short(v, money.numberFormat)}
            tickLine={false}
            axisLine={false}
          />
          <ChartTooltip
            content={({ active, payload }) => {
              const row = active ? (payload?.[0]?.payload as (typeof data)[number]) : undefined;
              return row ? (
                <Tip
                  title={formatDate(row.date)}
                  rows={[["Net worth", exact(row.amount, money), "var(--primary)"]]}
                />
              ) : null;
            }}
          />
          <Area
            dataKey="value"
            type="stepAfter"
            stroke="var(--primary)"
            strokeWidth={2}
            fill="url(#net-worth)"
          />
        </AreaChart>
      </ChartContainer>
      <DataTable
        columns={["Date", "Net worth"]}
        rows={points
          .filter((p, i) => i === points.length - 1 || p.amount !== points[i - 1]?.amount)
          .reverse()
          .map((p) => [formatDate(p.date), exact(p.amount, money)])}
      />
    </>
  );
}

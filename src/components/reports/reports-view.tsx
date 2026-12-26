"use client";

import { ChartColumn, ChartPie, TrendingUp } from "lucide-react";
import Link from "next/link";
import { CashFlowChart, NetWorthChart } from "@/components/dashboard/charts";
import { CategoryReport } from "@/components/reports/category-report";
import { RangePicker, type Preset } from "@/components/reports/range-picker";
import { Card, Panel } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Money } from "@/components/ui/money";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { ListSkeleton, LoadError } from "@/components/ui/query-state";
import { useReport } from "@/lib/api/hooks";
import { formatDate } from "@/lib/format-date";
import type { NumberFormat } from "@/lib/money/format";

export function ReportsView(props: {
  from: string;
  to: string;
  today: string;
  presets: Preset[];
  numberFormat: NumberFormat;
}) {
  const { data, error, refetch } = useReport(props.from, props.to);

  const header = (
    <>
      <PageHeader
        title="Reports"
        description={`${formatDate(props.from)} – ${formatDate(props.to)}`}
      />
      <RangePicker
        // Shows the new dates when a preset is chosen.
        key={`${props.from}:${props.to}`}
        presets={props.presets}
        from={props.from}
        to={props.to}
        today={props.today}
      />
    </>
  );
  if (error) {
    return (
      <div className="space-y-6">
        {header}
        {"status" in error && error.status === 422 ? (
          <Notice tone="error">Choose a range of at most five years.</Notice>
        ) : (
          <LoadError retry={() => void refetch()} />
        )}
      </div>
    );
  }
  if (!data) {
    return (
      <div className="space-y-6">
        {header}
        <ListSkeleton />
      </div>
    );
  }

  const money = (value: string) => (
    <Money value={value} currency={data.currency} numberFormat={props.numberFormat} />
  );
  const rate = (value: number | null) => (value === null ? "No income" : `${value}%`);
  const { totals, previous } = data;
  const tiles = [
    { label: "Income", value: money(totals.income), before: money(previous.income) },
    { label: "Spent", value: money(totals.expense), before: money(previous.expense) },
    { label: "Saved", value: money(totals.saved), before: money(previous.saved) },
    { label: "Savings rate", value: rate(totals.savingsRate), before: rate(previous.savingsRate) },
  ];
  const hasFlows = data.income.length > 0 || data.expense.length > 0;
  const shared = { currency: data.currency, numberFormat: props.numberFormat };
  const range = { from: data.from, to: data.to, ...shared };

  return (
    <div className="space-y-6">
      {header}
      {data.otherCurrencies.length > 0 && (
        <Notice tone="info">
          No exchange rate for {data.otherCurrencies.join(", ")} on some days, so the figures leave
          it out.{" "}
          <Link href="/settings/rates" className="text-primary underline">
            Exchange rates
          </Link>
        </Notice>
      )}

      <section aria-label="Totals" className="space-y-2">
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {tiles.map((tile) => (
            <Card key={tile.label} className="space-y-1">
              <dt className="text-sm text-muted-foreground">{tile.label}</dt>
              <dd className="font-display text-2xl font-semibold">{tile.value}</dd>
              <dd className="text-xs text-muted-foreground">Before: {tile.before}</dd>
            </Card>
          ))}
        </dl>
        <p className="text-sm text-muted-foreground">
          “Before” is {formatDate(previous.from)} – {formatDate(previous.to)}.
        </p>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Spending by category" className="min-w-0">
          {data.expense.length ? (
            <CategoryReport lines={data.expense} {...range} />
          ) : (
            <EmptyState icon={ChartPie} message="Nothing spent in this range." />
          )}
        </Panel>
        <Panel title="Income by category" className="min-w-0">
          {data.income.length ? (
            <CategoryReport lines={data.income} {...range} />
          ) : (
            <EmptyState icon={ChartPie} message="No income in this range." />
          )}
        </Panel>
        <Panel title="Income and spending" className="min-w-0 lg:col-span-2">
          {hasFlows ? (
            <CashFlowChart
              points={data.timeline.points}
              granularity={data.timeline.granularity}
              {...shared}
            />
          ) : (
            <EmptyState icon={ChartColumn} message="Nothing to chart in this range." />
          )}
        </Panel>
        <Panel title="Net worth" className="min-w-0 lg:col-span-2">
          {data.netWorth.length > 1 ? (
            <NetWorthChart points={data.netWorth} {...shared} />
          ) : (
            <EmptyState icon={TrendingUp} message="Choose more than a day to see a trend." />
          )}
        </Panel>
      </div>
    </div>
  );
}

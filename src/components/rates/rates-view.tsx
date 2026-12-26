"use client";

import { RefreshCw } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { BaseCurrency } from "@/components/rates/base-currency";
import { OwnRates } from "@/components/rates/own-rates";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { ListSkeleton, LoadError } from "@/components/ui/query-state";
import { useAccounts, useApiMutation, useRates, type Rates } from "@/lib/api/hooks";
import { formatDate } from "@/lib/format-date";
import { CURRENCIES, type CurrencyCode } from "@/lib/money/currencies";

const SOURCES: Record<string, string> = {
  manual: "Your rate",
  frankfurter: "Frankfurter",
  "currency-api": "Currency API",
};

function RateList({ rates, base }: { rates: Rates["rates"]; base: CurrencyCode }) {
  return (
    <ul className="divide-y divide-border">
      {rates.map((item) => (
        <li key={item.currency} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-3">
          <div className="min-w-0 text-sm">
            <p className="font-medium">{item.currency}</p>
            <p className="text-muted-foreground">{CURRENCIES[item.currency].name}</p>
          </div>
          <div className="min-w-0 text-right text-sm">
            {item.rate && item.rateDate ? (
              <>
                <p className="font-medium break-words tabular-nums">
                  1 {item.currency} = {item.rate} {base}
                </p>
                <p className="text-muted-foreground">
                  {SOURCES[item.source ?? ""] ?? item.source}, {formatDate(item.rateDate)}
                  {item.stale && <span className="font-medium text-warning"> · Out of date</span>}
                </p>
              </>
            ) : (
              <p className="text-warning">No rate yet</p>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

export function RatesView(props: { base: CurrencyCode; today: string; currency?: CurrencyCode }) {
  const rates = useRates();
  const accounts = useAccounts();
  const { mutateAsync, isPending } = useApiMutation<{ updated: number }>();
  const [error, setError] = useState<string>();

  const held = new Set(accounts.data?.map((a) => a.currency).filter((c) => c !== props.base));
  const mine = rates.data?.rates.filter((r) => held.has(r.currency)) ?? [];
  const rest = rates.data?.rates.filter((r) => !held.has(r.currency)) ?? [];
  const suggested =
    props.currency && props.currency !== props.base
      ? props.currency
      : ([...held][0] ?? (props.base === "USD" ? "EUR" : "USD"));

  async function update() {
    setError(undefined);
    const result = await mutateAsync({ method: "POST", path: "/api/v1/rates/refresh" });
    if (!result.ok) setError(result.message);
    else if (result.data.updated) toast.success("Rates updated");
    else toast.info("No new rates to download right now");
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title="Currencies and rates"
        back={{ href: "/settings", label: "Back to settings" }}
      />
      <BaseCurrency key={props.base} current={props.base} />

      <Panel
        title="Exchange rates"
        description="Downloaded daily. Your bank's rate may differ."
        action={
          <Button variant="secondary" size="sm" disabled={isPending} onClick={update}>
            <RefreshCw aria-hidden className={isPending ? "animate-spin" : ""} />
            Update now
          </Button>
        }
      >
        {error && <Notice tone="error">{error}</Notice>}
        {rates.isError || accounts.isError ? (
          <LoadError
            retry={() => {
              void rates.refetch();
              void accounts.refetch();
            }}
          />
        ) : !rates.data || !accounts.data ? (
          <ListSkeleton rows={3} />
        ) : (
          <>
            {mine.length ? (
              <section aria-label="Your currencies">
                <RateList rates={mine} base={rates.data.baseCurrency} />
              </section>
            ) : (
              <p className="text-sm text-muted-foreground">
                All your accounts are in {props.base}, so nothing needs converting.
              </p>
            )}
            <details>
              <summary className="cursor-pointer text-sm text-primary underline">
                {mine.length ? "Other currencies" : "All currencies"}
              </summary>
              <RateList rates={rest} base={rates.data.baseCurrency} />
            </details>
          </>
        )}
      </Panel>

      {accounts.data && (
        // Starts again when the base currency, or the currency asked about, changes.
        <OwnRates
          key={`${props.base}:${suggested}`}
          base={props.base}
          today={props.today}
          currency={suggested}
        />
      )}
    </div>
  );
}

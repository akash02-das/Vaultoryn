"use client";

import { Money } from "@/components/ui/money";
import { useSummary } from "@/lib/api/hooks";
import type { NumberFormat } from "@/lib/money/format";

/**
 * A foreign balance in the base currency, under the real one. Only for accounts counted in net
 * worth: it shows what each adds to the total.
 */
export function ConvertedBalance(props: {
  accountId: string;
  numberFormat: NumberFormat;
  withRate?: boolean;
}) {
  const { data } = useSummary();
  const found = data?.converted.find((c) => c.accountId === props.accountId);
  if (!data || !found) return null;
  return (
    <span className="block text-xs font-normal text-muted-foreground">
      ≈{" "}
      <Money
        value={found.balanceInBase}
        currency={data.baseCurrency}
        numberFormat={props.numberFormat}
        className="text-muted-foreground!"
      />
      {props.withRate && ` at 1 ${found.currency} = ${found.rate} ${data.baseCurrency}`}
    </span>
  );
}

import type { CurrencyCode } from "@/lib/money/currencies";
import { formatMoney, fromDecimalString, type NumberFormat } from "@/lib/money/format";

/** Shows a decimal string from a service. Negative amounts carry a minus sign as well as colour. */
export function Money(props: {
  value: string;
  currency: CurrencyCode;
  numberFormat: NumberFormat;
  className?: string;
}) {
  const minor = fromDecimalString(props.value);
  return (
    <span
      className={`amount tabular-nums break-all ${minor < 0n ? "text-expense" : ""} ${props.className ?? ""}`}
    >
      {formatMoney(minor, props.currency, { numberFormat: props.numberFormat })}
    </span>
  );
}

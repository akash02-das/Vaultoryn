import Link from "next/link";
import type { Summary } from "@/lib/api/hooks";
import { formatDate } from "@/lib/format-date";

const list = new Intl.ListFormat("en-GB");
const oldest = (rates: Summary["converted"]) => rates.map((r) => r.rateDate).sort()[0]!;
const codes = (rates: Summary["converted"]) =>
  list.format([...new Set(rates.map((r) => r.currency))]);

/** Says, on the net worth card, which money was converted and how fresh the rates are. */
export function ConversionNote({ converted }: { converted: Summary["converted"] }) {
  const used = converted.filter((c) => Number(c.balance) !== 0);
  if (used.length === 0) return null;
  const stale = used.filter((c) => c.stale);
  return (
    <div className="mt-5 space-y-1 border-t border-white/25 pt-3 text-sm text-white/90">
      <p>
        Includes {codes(used)}, converted at rates from {formatDate(oldest(used))} or later.{" "}
        <Link href="/settings/rates" className="text-white underline">
          Exchange rates
        </Link>
      </p>
      {stale.length > 0 && (
        <p className="font-medium text-white">
          Out of date: the {codes(stale)} rate is from {formatDate(oldest(stale))}.
        </p>
      )}
    </div>
  );
}

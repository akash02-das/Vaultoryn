import { CategoryGlyph, COLOR_CLASSES } from "@/components/categories/appearance";
import { Money } from "@/components/ui/money";
import type { Overview } from "@/lib/api/hooks";
import { fromDecimalString, toDecimalString, type NumberFormat } from "@/lib/money/format";

const SHOWN = 6;

/** Ranked bars rather than a pie: lengths are easier to compare than angles, and every
 * category is named, so nothing depends on telling colours apart. */
export function SpendingBreakdown({
  overview,
  numberFormat,
}: {
  overview: Overview;
  numberFormat: NumberFormat;
}) {
  const all = overview.spending.map((s) => ({ ...s, minor: fromDecimalString(s.amount) }));
  const total = all.reduce((sum, s) => sum + s.minor, 0n);
  const rest = all.slice(SHOWN).reduce((sum, s) => sum + s.minor, 0n);
  const rows = [
    ...all.slice(0, SHOWN),
    ...(rest > 0n
      ? [
          {
            categoryId: "other",
            name: "Everything else",
            icon: "tag" as const,
            color: "gray" as const,
            minor: rest,
            amount: toDecimalString(rest, overview.currency),
          },
        ]
      : []),
  ];
  const largest = rows.reduce((max, s) => (s.minor > max ? s.minor : max), 1n);

  return (
    <ul className="space-y-3.5">
      {rows.map((row) => (
        <li key={row.categoryId} className="space-y-1.5">
          <div className="flex items-center gap-2 text-sm">
            <CategoryGlyph icon={row.icon} color={row.color} />
            <span className="min-w-0 flex-1 truncate">{row.name}</span>
            <span className="text-xs text-muted-foreground">
              {Number((row.minor * 100n) / total)}%
            </span>
            <Money
              value={row.amount}
              currency={overview.currency}
              numberFormat={numberFormat}
              className="font-medium"
            />
          </div>
          <div aria-hidden className="h-2 overflow-hidden rounded-full bg-muted">
            <div
              className={`h-full rounded-full transition-[width] duration-500 ${COLOR_CLASSES[row.color].fill}`}
              style={{ width: `${Math.max(2, Number((row.minor * 100n) / largest))}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

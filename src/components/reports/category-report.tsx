import Link from "next/link";
import { CategoryGlyph, COLOR_CLASSES } from "@/components/categories/appearance";
import { Money } from "@/components/ui/money";
import type { Report } from "@/lib/api/hooks";
import type { NumberFormat } from "@/lib/money/format";

/** Categories of one kind. Each name opens the transactions that make up its figure. */
export function CategoryReport(props: {
  lines: Report["expense"];
  from: string;
  to: string;
  currency: Report["currency"];
  numberFormat: NumberFormat;
}) {
  const money = (value: string) => (
    <Money value={value} currency={props.currency} numberFormat={props.numberFormat} />
  );
  const link = (categoryId: string, name: string) => (
    <Link
      href={`/transactions?${new URLSearchParams({ categoryId, from: props.from, to: props.to })}`}
      className="min-w-0 flex-1 break-words underline-offset-2 hover:underline"
    >
      {name}
    </Link>
  );
  return (
    <ul className="space-y-4">
      {props.lines.map((line) => (
        <li key={line.categoryId} className="space-y-1.5 text-sm">
          <div className="flex items-center gap-2">
            <CategoryGlyph icon={line.icon} color={line.color} />
            {link(line.categoryId, line.name)}
            {line.share !== null && (
              <span className="text-xs text-muted-foreground">{line.share}%</span>
            )}
            <span className="font-medium">{money(line.amount)}</span>
          </div>
          {line.share !== null && (
            <div aria-hidden className="h-2 overflow-hidden rounded-full bg-muted">
              <div
                className={`h-full rounded-full ${COLOR_CLASSES[line.color].fill}`}
                style={{ width: `${Math.max(2, line.share)}%` }}
              />
            </div>
          )}
          {line.subcategories.length > 0 && (
            <ul className="space-y-1 pl-7 text-muted-foreground">
              {line.subcategories.map((sub) => (
                <li key={sub.categoryId} className="flex gap-2">
                  {link(sub.categoryId, sub.name)}
                  {money(sub.amount)}
                </li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
}

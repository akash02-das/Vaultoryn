import Link from "next/link";
import { CategoryGlyph } from "@/components/categories/appearance";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import type { Account, Category, Transaction } from "@/lib/api/hooks";
import { formatDate } from "@/lib/format-date";
import type { NumberFormat } from "@/lib/money/format";

type Props = {
  transactions: Transaction[];
  accounts: Account[];
  categories: Category[];
  numberFormat: NumberFormat;
};

export function TransactionRows({ transactions, accounts, categories, numberFormat }: Props) {
  return (
    <ul className="divide-y divide-border">
      {transactions.map((t) => {
        const category = categories.find((c) => c.id === t.categoryId);
        const incoming = t.type === "income" || t.refund;
        const detail = [
          t.payee ? category?.name : null,
          accounts.find((a) => a.id === t.accountId)?.name,
          t.refund ? "Refund" : null,
        ];
        return (
          <li key={t.id}>
            <Link
              href={`/transactions/${t.id}`}
              className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-accent/60 sm:px-5"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted">
                {category && <CategoryGlyph icon={category.icon} color={category.color} />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium break-words">
                  {t.payee ?? category?.name}
                </span>
                <span className="block text-xs break-words text-muted-foreground">
                  {detail.filter(Boolean).join(" · ")}
                </span>
              </span>
              <span className="max-w-[55%] text-right text-sm font-semibold">
                <span className={incoming ? "text-income" : undefined}>
                  {incoming && "+"}
                  <Money
                    value={incoming ? t.amount : `-${t.amount}`}
                    currency={t.currency}
                    numberFormat={numberFormat}
                  />
                </span>
                {t.originalCurrency && t.originalAmount && (
                  <span className="block text-xs font-normal text-muted-foreground">
                    <Money
                      value={t.originalAmount}
                      currency={t.originalCurrency}
                      numberFormat={numberFormat}
                    />
                  </span>
                )}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Transactions grouped by day, in the order given. */
export function TransactionList(props: Props) {
  const days = [...new Set(props.transactions.map((t) => t.date))];
  return days.map((date) => (
    <section key={date} aria-labelledby={`day-${date}`} className="space-y-2">
      <h2 id={`day-${date}`} className="px-1 text-sm font-medium text-muted-foreground">
        {formatDate(date)}
      </h2>
      <Card className="overflow-hidden p-0 sm:p-0">
        <TransactionRows
          {...props}
          transactions={props.transactions.filter((t) => t.date === date)}
        />
      </Card>
    </section>
  ));
}

import Link from "next/link";
import { CategoryGlyph } from "@/components/categories/appearance";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import type { NumberFormat } from "@/lib/money/format";
import type { listAccounts } from "@/modules/accounts/service";
import type { listCategories } from "@/modules/categories/service";
import type { listTransactions } from "@/modules/transactions/service";

export type Transaction = Awaited<ReturnType<typeof listTransactions>>[number];

export const formatDate = (date: string) =>
  new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" }).format(
    new Date(`${date}T00:00:00Z`),
  );

/** Transactions grouped by day, in the order given. */
export function TransactionList(props: {
  transactions: Transaction[];
  accounts: Awaited<ReturnType<typeof listAccounts>>;
  categories: Awaited<ReturnType<typeof listCategories>>;
  numberFormat: NumberFormat;
}) {
  const accounts = new Map(props.accounts.map((a) => [a.id, a]));
  const categories = new Map(props.categories.map((c) => [c.id, c]));
  const days = [...new Set(props.transactions.map((t) => t.date))];

  return days.map((date) => (
    <section key={date} aria-labelledby={`day-${date}`} className="space-y-2">
      <h2 id={`day-${date}`} className="text-sm font-medium text-muted">
        {formatDate(date)}
      </h2>
      <Card className="p-0!">
        <ul className="divide-y divide-border">
          {props.transactions
            .filter((t) => t.date === date)
            .map((t) => {
              const category = categories.get(t.categoryId);
              const incoming = t.type === "income" || t.refund;
              const detail = [
                t.payee ? category?.name : null,
                accounts.get(t.accountId)?.name,
                t.refund ? "Refund" : null,
              ];
              return (
                <li key={t.id}>
                  <Link
                    href={`/transactions/${t.id}`}
                    className="flex items-center gap-3 px-4 py-3 hover:bg-background"
                  >
                    {category && <CategoryGlyph icon={category.icon} color={category.color} />}
                    <span className="min-w-0 flex-1">
                      <span className="block break-words">{t.payee ?? category?.name}</span>
                      <span className="block text-xs break-words text-muted">
                        {detail.filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <span className="max-w-[55%] text-right font-medium">
                      <span className={incoming ? "text-income" : undefined}>
                        {incoming && "+"}
                        <Money
                          value={incoming ? t.amount : `-${t.amount}`}
                          currency={t.currency}
                          numberFormat={props.numberFormat}
                        />
                      </span>
                      {t.originalCurrency && t.originalAmount && (
                        <span className="block text-xs font-normal text-muted">
                          <Money
                            value={t.originalAmount}
                            currency={t.originalCurrency}
                            numberFormat={props.numberFormat}
                          />
                        </span>
                      )}
                    </span>
                  </Link>
                </li>
              );
            })}
        </ul>
      </Card>
    </section>
  ));
}

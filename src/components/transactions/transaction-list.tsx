import { EditActivity } from "@/components/dialogs/content";
import { DialogLink } from "@/components/ui/form-dialog";
import { ArrowLeftRight } from "lucide-react";
import { CategoryGlyph } from "@/components/categories/appearance";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { isTransfer, type Account, type Activity, type Category } from "@/lib/api/hooks";
import { formatDate } from "@/lib/format-date";
import type { CurrencyCode } from "@/lib/money/currencies";
import type { NumberFormat } from "@/lib/money/format";

type Props = {
  transactions: Activity[];
  accounts: Account[];
  categories: Category[];
  numberFormat: NumberFormat;
  /** On an account's own page, transfers show as money in or out of it. */
  accountId?: string;
  /** For lists that are not grouped by day. */
  showDate?: boolean;
  /** Present while choosing several: rows become checkboxes instead of links. */
  selection?: {
    selected: Activity[];
    toggle: (item: Activity) => void;
  };
};

type Row = {
  href: string;
  icon: React.ReactNode;
  title: React.ReactNode;
  detail: (string | null | undefined)[];
  amount: { value: string; currency: CurrencyCode; tone: "in" | "out" | "moved" };
  note?: { label?: string; value: string; currency: CurrencyCode };
};

function describe(item: Activity, { accounts, categories, accountId }: Props): Row {
  const name = (id: string) => accounts.find((a) => a.id === id)?.name;

  if (isTransfer(item)) {
    const arriving = accountId === item.toAccountId;
    const leaving = accountId === item.fromAccountId;
    const fee = item.feeAmount
      ? { label: "Fee", value: item.feeAmount, currency: item.currency }
      : undefined;
    const exchanged = item.currency !== item.receivedCurrency;
    return {
      href: `/transactions/transfer/${item.id}`,
      icon: <ArrowLeftRight aria-hidden className="size-5 text-primary" />,
      title: `${name(item.fromAccountId)} → ${name(item.toAccountId)}`,
      detail: ["Transfer", item.notes],
      amount: arriving
        ? { value: item.receivedAmount, currency: item.receivedCurrency, tone: "in" }
        : { value: item.amount, currency: item.currency, tone: leaving ? "out" : "moved" },
      // The fee leaves the sending account, so it is not shown on the receiving one.
      note: arriving
        ? undefined
        : (fee ??
          (exchanged
            ? { value: item.receivedAmount, currency: item.receivedCurrency }
            : undefined)),
    };
  }

  const category = categories.find((c) => c.id === item.categoryId);
  return {
    href: `/transactions/${item.id}`,
    icon: category && <CategoryGlyph icon={category.icon} color={category.color} />,
    title: item.payee ?? category?.name,
    detail: [
      item.payee ? category?.name : null,
      name(item.accountId),
      item.refund ? "Refund" : null,
    ],
    amount: {
      value: item.amount,
      currency: item.currency,
      tone: item.type === "income" || item.refund ? "in" : "out",
    },
    note:
      item.originalAmount && item.originalCurrency
        ? { value: item.originalAmount, currency: item.originalCurrency }
        : undefined,
  };
}

export function TransactionRows(props: Props) {
  const { numberFormat, selection, showDate } = props;
  // One category change covers expenses or income, never both, and transfers have none.
  const chosen = selection?.selected[0];
  const chosenType = chosen && !isTransfer(chosen) ? chosen.type : undefined;
  return (
    <ul className="divide-y divide-border">
      {props.transactions.map((item) => {
        const { href, icon, title, detail, amount, note } = describe(item, props);
        const selectable =
          !isTransfer(item) && (chosenType === undefined || item.type === chosenType);
        const row =
          "flex items-center gap-3 px-4 py-3 transition-colors hover:bg-accent/60 sm:px-5";
        const content = (
          <>
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted">
              {icon}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium break-words">{title}</span>
              <span className="block text-xs break-words text-muted-foreground">
                {[showDate && formatDate(item.date), ...detail].filter(Boolean).join(" · ")}
              </span>
            </span>
            <span className="max-w-[55%] text-right text-sm font-semibold">
              <span className={amount.tone === "in" ? "text-income" : undefined}>
                {amount.tone === "in" && "+"}
                <Money
                  value={amount.tone === "out" ? `-${amount.value}` : amount.value}
                  currency={amount.currency}
                  numberFormat={numberFormat}
                />
              </span>
              {note && (
                <span className="block text-xs font-normal text-muted-foreground">
                  {note.label && `${note.label} `}
                  <Money value={note.value} currency={note.currency} numberFormat={numberFormat} />
                </span>
              )}
            </span>
          </>
        );
        return (
          <li key={item.id}>
            {selection ? (
              <label className={`${row} ${selectable ? "cursor-pointer" : "opacity-50"}`}>
                <input
                  type="checkbox"
                  className="size-4 shrink-0 accent-primary"
                  disabled={!selectable}
                  checked={selection.selected.some((s) => s.id === item.id)}
                  onChange={() => selection.toggle(item)}
                />
                {content}
              </label>
            ) : (
              <DialogLink
                href={href}
                className={row}
                dialog={{
                  title: `${item.deleted ? "Deleted" : "Edit"} ${isTransfer(item) ? "transfer" : item.type}`,
                  content: <EditActivity item={item} />,
                }}
              >
                {content}
              </DialogLink>
            )}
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

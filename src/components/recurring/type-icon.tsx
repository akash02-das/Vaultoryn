import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight } from "lucide-react";

const TYPES = {
  expense: { icon: ArrowUpRight, label: "Expense", tone: "text-expense" },
  income: { icon: ArrowDownLeft, label: "Income", tone: "text-income" },
  transfer: { icon: ArrowLeftRight, label: "Transfer", tone: "text-muted-foreground" },
};

export function TypeIcon({ type }: { type: keyof typeof TYPES }) {
  const { icon: Icon, label, tone } = TYPES[type];
  return (
    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted">
      <Icon aria-hidden className={`size-5 ${tone}`} />
      <span className="sr-only">{label}</span>
    </span>
  );
}

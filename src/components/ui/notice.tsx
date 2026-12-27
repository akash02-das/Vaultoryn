import { CircleAlert, Info } from "lucide-react";

export function Notice({ tone, children }: { tone: "error" | "info"; children: React.ReactNode }) {
  const Icon = tone === "error" ? CircleAlert : Info;
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={`flex items-start gap-2 rounded-control border px-3 py-2 text-sm animate-in fade-in-0 ${tone === "error" ? "border-expense/40 bg-expense/5 text-expense" : "border-border bg-muted text-foreground"}`}
    >
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
      <span className="min-w-0">{children}</span>
    </p>
  );
}

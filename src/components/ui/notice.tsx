export function Notice({ tone, children }: { tone: "error" | "info"; children: React.ReactNode }) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={`rounded-control border border-border px-3 py-2 text-sm ${tone === "error" ? "text-expense" : "text-foreground"}`}
    >
      {children}
    </p>
  );
}

import { Vault } from "lucide-react";

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2 font-display text-lg font-semibold">
      <Vault aria-hidden className="size-6 text-accent" />
      <span className={compact ? "sr-only min-[75rem]:not-sr-only" : undefined}>Vaultoryn</span>
    </span>
  );
}

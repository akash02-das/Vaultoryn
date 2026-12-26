import { Vault } from "lucide-react";

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 font-display text-lg font-semibold tracking-tight">
      <span className="flex size-8 items-center justify-center rounded-md bg-linear-to-br from-(--hero-from) to-(--hero-to) text-white">
        <Vault aria-hidden className="size-4.5" />
      </span>
      <span className={compact ? "sr-only min-[75rem]:not-sr-only" : undefined}>Vaultoryn</span>
    </span>
  );
}

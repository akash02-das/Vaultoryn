import { Settings } from "lucide-react";
import { cookies } from "next/headers";
import Link from "next/link";
import { Brand } from "@/components/brand";
import { QueryProvider } from "@/components/query-provider";
import { RecurringRunner } from "@/components/recurring/runner";
import { Nav } from "@/components/shell/nav";
import { PrivacyArea, PrivacyToggle } from "@/components/shell/privacy";
import { SignOutButton } from "@/components/shell/sign-out-buttons";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { VaultProvider } from "@/components/shell/vault";
import { buttonClass } from "@/components/ui/button";
import { DialogHost } from "@/components/ui/form-dialog";
import { Toaster } from "@/components/ui/sonner";
import type { CurrencyCode } from "@/lib/money/currencies";
import { requireVault } from "@/lib/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, vault } = await requireVault();
  // Read here so that hidden amounts are never drawn readable first.
  const hidden = (await cookies()).get("private")?.value === "1";

  return (
    <QueryProvider key={user.id}>
      <RecurringRunner />
      <VaultProvider
        baseCurrency={vault.baseCurrency as CurrencyCode}
        numberFormat={vault.numberFormat}
        timezone={vault.timezone}
      >
        <DialogHost>
          <PrivacyArea initial={hidden}>
            <div className="md:grid md:min-h-dvh md:grid-cols-[4.5rem_1fr] min-[75rem]:grid-cols-[15rem_1fr]">
              <aside className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-surface/95 p-2 backdrop-blur md:sticky md:top-0 md:h-dvh md:border-t-0 md:border-r md:px-2 md:py-4 min-[75rem]:px-4">
                <div className="mb-8 hidden justify-center md:flex min-[75rem]:justify-start min-[75rem]:px-2">
                  <Brand compact />
                </div>
                <Nav />
              </aside>
              <div className="min-w-0">
                <header className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-border bg-background/85 px-4 py-2.5 backdrop-blur md:px-6">
                  <p className="flex min-w-0 items-center gap-2.5 text-sm font-medium">
                    <span
                      aria-hidden
                      className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent font-display text-primary uppercase"
                    >
                      {[...vault.name][0]}
                    </span>
                    <span className="truncate">{vault.name}</span>
                  </p>
                  <div className="flex shrink-0 items-center gap-1">
                    <Link
                      href="/settings"
                      aria-label="Settings"
                      className={buttonClass("ghost", "px-3 md:hidden")}
                    >
                      <Settings aria-hidden className="size-5" />
                    </Link>
                    <PrivacyToggle />
                    <ThemeToggle />
                    <SignOutButton />
                  </div>
                </header>
                <main className="mx-auto max-w-6xl p-4 pb-28 md:p-6 md:pb-10">{children}</main>
              </div>
            </div>
          </PrivacyArea>
        </DialogHost>
      </VaultProvider>
      <Toaster position="top-center" />
    </QueryProvider>
  );
}

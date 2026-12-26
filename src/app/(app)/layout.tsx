import { Brand } from "@/components/brand";
import { QueryProvider } from "@/components/query-provider";
import { Nav } from "@/components/shell/nav";
import { SignOutButton } from "@/components/shell/sign-out-buttons";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { Toaster } from "@/components/ui/sonner";
import { requireVault } from "@/lib/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, vault } = await requireVault();

  return (
    <QueryProvider key={user.id}>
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
              <ThemeToggle />
              <SignOutButton />
            </div>
          </header>
          <main className="mx-auto max-w-6xl p-4 pb-28 md:p-6 md:pb-10">{children}</main>
        </div>
      </div>
      <Toaster position="top-center" />
    </QueryProvider>
  );
}

import { Brand } from "@/components/brand";
import { Nav } from "@/components/shell/nav";
import { SignOutButton } from "@/components/shell/sign-out-buttons";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { requireVault } from "@/lib/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { vault } = await requireVault();

  return (
    <div className="md:grid md:min-h-dvh md:grid-cols-[4.5rem_1fr] min-[75rem]:grid-cols-[14rem_1fr]">
      <aside className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-surface p-2 md:static md:border-t-0 md:border-r md:px-2 md:py-4 min-[75rem]:px-4">
        <div className="mb-6 hidden justify-center md:flex min-[75rem]:justify-start min-[75rem]:px-3">
          <Brand compact />
        </div>
        <Nav />
      </aside>
      <div className="min-w-0">
        <header className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
          <p className="truncate text-sm font-medium">{vault.name}</p>
          <div className="flex shrink-0 items-center gap-1">
            <ThemeToggle />
            <SignOutButton />
          </div>
        </header>
        <main className="mx-auto max-w-5xl p-4 pb-24 md:p-6">{children}</main>
      </div>
    </div>
  );
}

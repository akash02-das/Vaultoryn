import { Brand } from "@/components/brand";
import { Nav } from "@/components/shell/nav";
import { SignOutButton } from "@/components/shell/sign-out-buttons";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { requireVault } from "@/lib/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { vault } = await requireVault();

  return (
    <div className="md:grid md:min-h-dvh md:grid-cols-[14rem_1fr]">
      <aside className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-surface p-2 md:static md:border-t-0 md:border-r md:p-4">
        <div className="mb-6 hidden px-3 md:block">
          <Brand />
        </div>
        <Nav />
      </aside>
      <div className="min-w-0">
        <header className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
          <p className="truncate text-sm font-medium">{vault.name}</p>
          <div className="flex items-center gap-1">
            <ThemeToggle />
            <SignOutButton />
          </div>
        </header>
        <main className="mx-auto max-w-5xl p-4 pb-24 md:p-6">{children}</main>
      </div>
    </div>
  );
}

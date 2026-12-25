import type { Metadata } from "next";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { SignOutButton } from "@/components/shell/sign-out-buttons";
import { Card } from "@/components/ui/card";
import { requireVault } from "@/lib/session";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const { user, vault } = await requireVault();
  const rows = [
    ["Name", user.name],
    ["Email", user.email],
    ["Base currency", vault.baseCurrency],
    ["Number format", vault.numberFormat === "south_asian" ? "South Asian" : "International"],
    ["Timezone", vault.timezone],
  ];

  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-semibold">Settings</h1>
      <Card>
        <dl className="space-y-3 text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4">
              <dt className="text-muted">{label}</dt>
              <dd className="truncate">{value}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <Link
        href="/settings/categories"
        className="flex items-center justify-between rounded-card border border-border bg-surface p-6 hover:bg-background"
      >
        <span>
          <span className="block font-display text-lg font-semibold">Categories</span>
          <span className="text-sm text-muted">What your money comes from and goes to</span>
        </span>
        <ChevronRight aria-hidden className="size-5 text-muted" />
      </Link>
      <Card className="space-y-3">
        <h2 className="font-display text-lg font-semibold">Security</h2>
        <SignOutButton everywhere />
      </Card>
    </div>
  );
}

import { ArrowRightLeft, ChevronRight, ShieldCheck, Tags, UserRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { SignOutButton } from "@/components/shell/sign-out-buttons";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requireVault } from "@/lib/session";

export const metadata: Metadata = { title: "Settings" };

const badge =
  "flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-primary";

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
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="Settings" />
      <Card className="space-y-4">
        <h2 className="flex items-center gap-3 font-display text-lg font-semibold">
          <span className={badge}>
            <UserRound aria-hidden className="size-5" />
          </span>
          Profile
        </h2>
        <dl className="divide-y divide-border text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4 py-2.5">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="truncate">{value}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <Link
        href="/settings/categories"
        className="flex items-center gap-4 rounded-card border border-border bg-card p-5 shadow-(--shadow-card) transition-colors hover:border-primary sm:p-6"
      >
        <span className={badge}>
          <Tags aria-hidden className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-display text-lg font-semibold">Categories</span>
          <span className="text-sm text-muted-foreground">
            What your money comes from and goes to
          </span>
        </span>
        <ChevronRight aria-hidden className="size-5 text-muted-foreground" />
      </Link>
      <Link
        href="/settings/rates"
        className="flex items-center gap-4 rounded-card border border-border bg-card p-5 shadow-(--shadow-card) transition-colors hover:border-primary sm:p-6"
      >
        <span className={badge}>
          <ArrowRightLeft aria-hidden className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-display text-lg font-semibold">Currencies and rates</span>
          <span className="text-sm text-muted-foreground">
            Your base currency and how others convert into it
          </span>
        </span>
        <ChevronRight aria-hidden className="size-5 text-muted-foreground" />
      </Link>
      <Card className="space-y-4">
        <h2 className="flex items-center gap-3 font-display text-lg font-semibold">
          <span className={badge}>
            <ShieldCheck aria-hidden className="size-5" />
          </span>
          Security
        </h2>
        <SignOutButton everywhere />
      </Card>
    </div>
  );
}

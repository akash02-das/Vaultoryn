import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AddDefaultsButton } from "@/components/categories/add-defaults-button";
import { CategoryList } from "@/components/categories/category-list";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { requireVault } from "@/lib/session";
import { listCategories } from "@/modules/categories/service";

export const metadata: Metadata = { title: "Categories" };

export default async function CategoriesPage({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string; archived?: string }>;
}) {
  const { user } = await requireVault();
  const query = await searchParams;
  const kind = query.kind === "income" ? "income" : "expense";
  const showArchived = query.archived === "true";
  const categories = await listCategories(user.id, { kind, includeArchived: true });
  const hidden = categories.filter((c) => c.archived).length;
  const shown = categories.filter((c) => showArchived || !c.archived);

  return (
    <div className="space-y-5">
      <Link href="/settings" className="text-sm text-primary underline">
        Back to settings
      </Link>
      <div className="flex items-center justify-between gap-2">
        <h1 className="font-display text-2xl font-semibold">Categories</h1>
        <Link href={`/settings/categories/new?kind=${kind}`} className={buttonClass()}>
          <Plus aria-hidden className="size-4" />
          Add category
        </Link>
      </div>

      <nav aria-label="Category kind" className="flex gap-2">
        {(["expense", "income"] as const).map((value) => (
          <Link
            key={value}
            href={`/settings/categories?kind=${value}`}
            aria-current={value === kind ? "page" : undefined}
            className="rounded-control border border-border px-4 py-2 text-sm aria-[current=page]:border-primary aria-[current=page]:font-medium aria-[current=page]:text-primary"
          >
            {value === "expense" ? "Expenses" : "Income"}
          </Link>
        ))}
      </nav>

      {shown.length === 0 ? (
        <Card>
          <p className="text-sm text-muted">
            {categories.length === 0
              ? `No ${kind} categories. Add the defaults below, or create your own.`
              : "All of these categories are archived."}
          </p>
        </Card>
      ) : (
        <CategoryList kind={kind} items={shown} />
      )}

      {hidden > 0 && (
        <Link
          href={`/settings/categories?kind=${kind}${showArchived ? "" : "&archived=true"}`}
          className="inline-block text-sm text-primary underline"
        >
          {showArchived ? "Hide archived" : `Show archived (${hidden})`}
        </Link>
      )}

      <AddDefaultsButton />
    </div>
  );
}

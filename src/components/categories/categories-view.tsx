"use client";

import { AddCategory } from "@/components/dialogs/content";
import { DialogLink } from "@/components/ui/form-dialog";
import { Plus, Tags } from "lucide-react";
import Link from "next/link";
import { AddDefaultsButton } from "@/components/categories/add-defaults-button";
import { CategoryList } from "@/components/categories/category-list";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { ListSkeleton, LoadError } from "@/components/ui/query-state";
import { useCategories } from "@/lib/api/hooks";
import type { CategoryKind } from "@/modules/categories/types";

export function CategoriesView({
  kind,
  showArchived,
}: {
  kind: CategoryKind;
  showArchived: boolean;
}) {
  const { data, isError, refetch } = useCategories();
  const categories = data?.filter((c) => c.kind === kind);
  const hidden = categories?.filter((c) => c.archived).length ?? 0;
  const shown = categories?.filter((c) => showArchived || !c.archived) ?? [];

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title="Categories" back={{ href: "/settings", label: "Back to settings" }}>
        <DialogLink
          href={`/settings/categories/new?kind=${kind}`}
          dialog={{
            title: `Add ${kind === "expense" ? "an expense" : "an income"} category`,
            content: <AddCategory kind={kind} />,
          }}
          className={buttonClass()}
        >
          <Plus aria-hidden />
          Add category
        </DialogLink>
      </PageHeader>

      <nav aria-label="Category kind" className="inline-flex gap-1 rounded-control bg-muted p-1">
        {(["expense", "income"] as const).map((value) => (
          <Link
            key={value}
            href={`/settings/categories?kind=${value}`}
            aria-current={value === kind ? "page" : undefined}
            className="rounded-md px-5 py-1.5 text-sm text-muted-foreground transition-colors aria-[current=page]:bg-card aria-[current=page]:font-medium aria-[current=page]:text-primary aria-[current=page]:shadow-sm"
          >
            {value === "expense" ? "Expenses" : "Income"}
          </Link>
        ))}
      </nav>

      {isError ? (
        <LoadError retry={() => void refetch()} />
      ) : !categories ? (
        <ListSkeleton rows={6} />
      ) : shown.length === 0 ? (
        <Card>
          <EmptyState
            icon={Tags}
            message={
              categories.length === 0
                ? `No ${kind} categories. Add the defaults below, or create your own.`
                : "All of these categories are archived."
            }
          />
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

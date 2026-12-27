import { PageHeader } from "@/components/ui/page-header";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { CategoryForm } from "@/components/categories/category-form";
import { ArchiveActions } from "@/components/ui/archive-actions";
import { Card } from "@/components/ui/card";
import { requireVault } from "@/lib/session";
import { listCategories } from "@/modules/categories/service";

export const metadata: Metadata = { title: "Edit category" };

export default async function EditCategoryPage({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await requireVault();
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  // Only this user's categories are listed, so another user's ID is simply not found.
  const categories = await listCategories(user.id, { includeArchived: true });
  const category = categories.find((c) => c.id === id.data);
  if (!category) notFound();

  const parents = categories.filter(
    (c) =>
      c.kind === category.kind &&
      c.parentId === null &&
      c.id !== category.id &&
      (!c.archived || c.id === category.parentId),
  );
  const list = `/settings/categories?kind=${category.kind}`;

  return (
    <div className="mx-auto max-w-md space-y-6">
      <PageHeader title="Edit category" back={{ href: list, label: "Back to categories" }} />
      {category.archived && <p className="text-sm text-warning">This category is archived.</p>}
      <Card>
        <CategoryForm
          categoryId={category.id}
          kind={category.kind}
          parents={parents}
          hasChildren={categories.some((c) => c.parentId === category.id)}
          defaults={{
            name: category.name,
            parentId: category.parentId ?? "",
            icon: category.icon,
            color: category.color,
          }}
        />
      </Card>
      <ArchiveActions
        path={`/api/v1/categories/${category.id}`}
        listHref={list}
        noun="category"
        archived={category.archived}
        archiveMessage="It and its subcategories are hidden. You can restore them."
        deleteMessage="This cannot be undone."
      />
    </div>
  );
}

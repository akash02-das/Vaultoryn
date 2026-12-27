import { PageHeader } from "@/components/ui/page-header";
import type { Metadata } from "next";
import { CategoryForm } from "@/components/categories/category-form";
import { Card } from "@/components/ui/card";
import { requireVault } from "@/lib/session";
import { listCategories } from "@/modules/categories/service";

export const metadata: Metadata = { title: "Add category" };

export default async function NewCategoryPage({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string; parent?: string }>;
}) {
  const { user } = await requireVault();
  const query = await searchParams;
  const kind = query.kind === "income" ? "income" : "expense";
  const parents = (await listCategories(user.id, { kind })).filter((c) => c.parentId === null);
  const parent = parents.find((c) => c.id === query.parent);

  return (
    <div className="mx-auto max-w-md space-y-6">
      <PageHeader
        title={`Add ${kind === "expense" ? "an expense" : "an income"} category`}
        back={{ href: `/settings/categories?kind=${kind}`, label: "Back to categories" }}
      />
      <Card>
        <CategoryForm
          kind={kind}
          parents={parents}
          defaults={{
            name: "",
            parentId: parent?.id ?? "",
            icon: parent?.icon ?? "tag",
            color: parent?.color ?? "gray",
          }}
        />
      </Card>
    </div>
  );
}

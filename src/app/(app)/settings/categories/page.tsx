import type { Metadata } from "next";
import { CategoriesView } from "@/components/categories/categories-view";
import { requireVault } from "@/lib/session";

export const metadata: Metadata = { title: "Categories" };

export default async function CategoriesPage({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string; archived?: string }>;
}) {
  await requireVault();
  const query = await searchParams;
  const kind = query.kind === "income" ? "income" : "expense";
  return <CategoriesView kind={kind} showArchived={query.archived === "true"} />;
}

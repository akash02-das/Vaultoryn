"use client";

import { AddCategory, EditCategory } from "@/components/dialogs/content";
import { DialogLink } from "@/components/ui/form-dialog";
import { ArrowDown, ArrowUp, Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { Notice } from "@/components/ui/notice";
import { useApiMutation } from "@/lib/api/hooks";
import type { CategoryColor, CategoryIcon, CategoryKind } from "@/modules/categories/types";
import { CategoryGlyph } from "./appearance";

export type ListItem = {
  id: string;
  parentId: string | null;
  name: string;
  icon: CategoryIcon;
  color: CategoryColor;
  archived: boolean;
};

const control =
  "flex size-9 shrink-0 items-center justify-center rounded-control text-muted-foreground hover:bg-background hover:text-foreground aria-disabled:opacity-30";

export function CategoryList({ kind, items }: { kind: CategoryKind; items: ListItem[] }) {
  const [error, setError] = useState<string>();
  const { mutateAsync, isPending } = useApiMutation();

  const active = (parentId: string | null) =>
    items.filter((item) => item.parentId === parentId && !item.archived);

  async function move(item: ListItem, step: -1 | 1) {
    const ids = active(item.parentId).map((sibling) => sibling.id);
    const from = ids.indexOf(item.id);
    const to = from + step;
    if (isPending || to < 0 || to >= ids.length) return;
    [ids[from], ids[to]] = [ids[to]!, ids[from]!];

    setError(undefined);
    // The mutation stays pending until the list has been fetched again.
    const result = await mutateAsync({
      method: "PUT",
      path: "/api/v1/categories/order",
      body: { kind, parentId: item.parentId, ids },
    });
    if (!result.ok) setError(result.message);
  }

  return (
    <div className="space-y-3">
      {error && <Notice tone="error">{error}</Notice>}
      <ul
        aria-busy={isPending}
        className="divide-y divide-border overflow-hidden rounded-card border border-border bg-card shadow-(--shadow-card)"
      >
        {items.map((item) => {
          const siblings = active(item.parentId);
          const index = siblings.findIndex((sibling) => sibling.id === item.id);
          // aria-disabled rather than disabled, so keyboard focus stays on the button.
          const arrow = (step: -1 | 1, label: string, Icon: typeof ArrowUp) => (
            <button
              type="button"
              className={control}
              aria-label={`Move ${item.name} ${label}`}
              aria-disabled={index + step < 0 || index + step >= siblings.length}
              onClick={() => move(item, step)}
            >
              <Icon aria-hidden className="size-4" />
            </button>
          );
          return (
            <li
              key={item.id}
              className={`flex items-center gap-1 py-2 pr-2 transition-colors hover:bg-accent/40 ${item.parentId ? "pl-9" : "pl-3"}`}
            >
              <CategoryGlyph icon={item.icon} color={item.color} />
              <span className="min-w-0 flex-1 px-2 text-sm break-words">
                {item.name}
                {item.archived && (
                  <span className="ml-2 text-xs text-muted-foreground">Archived</span>
                )}
              </span>
              {!item.archived && (
                <>
                  {arrow(-1, "up", ArrowUp)}
                  {arrow(1, "down", ArrowDown)}
                </>
              )}
              {!item.parentId && !item.archived ? (
                <DialogLink
                  href={`/settings/categories/new?kind=${kind}&parent=${item.id}`}
                  dialog={{
                    title: `Add ${kind === "expense" ? "an expense" : "an income"} category`,
                    content: <AddCategory kind={kind} parentId={item.id} />,
                  }}
                  className={control}
                  aria-label={`Add subcategory to ${item.name}`}
                >
                  <Plus aria-hidden className="size-4" />
                </DialogLink>
              ) : (
                // Keeps the other buttons aligned across rows.
                !item.archived && <span aria-hidden className="size-9 shrink-0" />
              )}
              <DialogLink
                href={`/settings/categories/${item.id}`}
                dialog={{ title: "Edit category", content: <EditCategory id={item.id} /> }}
                className={control}
                aria-label={`Edit ${item.name}`}
              >
                <Pencil aria-hidden className="size-4" />
              </DialogLink>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

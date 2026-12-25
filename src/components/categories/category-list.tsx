"use client";

import { ArrowDown, ArrowUp, Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Notice } from "@/components/ui/notice";
import { apiRequest } from "@/lib/api/client";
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
  "flex size-9 shrink-0 items-center justify-center rounded-control text-muted hover:bg-background hover:text-foreground aria-disabled:opacity-30";

export function CategoryList({ kind, items }: { kind: CategoryKind; items: ListItem[] }) {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const waiting = busy || refreshing;

  const active = (parentId: string | null) =>
    items.filter((item) => item.parentId === parentId && !item.archived);

  async function move(item: ListItem, step: -1 | 1) {
    const ids = active(item.parentId).map((sibling) => sibling.id);
    const from = ids.indexOf(item.id);
    const to = from + step;
    if (waiting || to < 0 || to >= ids.length) return;
    [ids[from], ids[to]] = [ids[to]!, ids[from]!];

    setBusy(true);
    setError(undefined);
    const result = await apiRequest("PUT", "/api/v1/categories/order", {
      kind,
      parentId: item.parentId,
      ids,
    });
    setBusy(false);
    if (!result.ok) {
      if (result.status === 401) router.push("/sign-in");
      else setError(result.message);
    }
    // Also after a failure: the list may have changed elsewhere.
    startRefresh(() => router.refresh());
  }

  return (
    <div className="space-y-3">
      {error && <Notice tone="error">{error}</Notice>}
      <ul
        aria-busy={waiting}
        className="divide-y divide-border rounded-card border border-border bg-surface"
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
              className={`flex items-center gap-1 py-2 pr-2 ${item.parentId ? "pl-9" : "pl-3"}`}
            >
              <CategoryGlyph icon={item.icon} color={item.color} />
              <span className="min-w-0 flex-1 px-2 text-sm break-words">
                {item.name}
                {item.archived && <span className="ml-2 text-xs text-muted">Archived</span>}
              </span>
              {!item.archived && (
                <>
                  {arrow(-1, "up", ArrowUp)}
                  {arrow(1, "down", ArrowDown)}
                </>
              )}
              {!item.parentId && !item.archived ? (
                <Link
                  href={`/settings/categories/new?kind=${kind}&parent=${item.id}`}
                  className={control}
                  aria-label={`Add subcategory to ${item.name}`}
                >
                  <Plus aria-hidden className="size-4" />
                </Link>
              ) : (
                // Keeps the other buttons aligned across rows.
                !item.archived && <span aria-hidden className="size-9 shrink-0" />
              )}
              <Link
                href={`/settings/categories/${item.id}`}
                className={control}
                aria-label={`Edit ${item.name}`}
              >
                <Pencil aria-hidden className="size-4" />
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

"use client";

import { AddTransaction } from "@/components/dialogs/content";
import { DialogLink } from "@/components/ui/form-dialog";
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  ListChecks,
  Plus,
  SearchX,
  SlidersHorizontal,
  Trash2,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { BulkBar } from "@/components/transactions/bulk-bar";
import { DebouncedInput, FILTER_KEYS, Filters } from "@/components/transactions/filters";
import { QuickAdd } from "@/components/transactions/quick-add";
import { TransactionList, TransactionRows } from "@/components/transactions/transaction-list";
import { Button, buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { ListSkeleton, LoadError } from "@/components/ui/query-state";
import {
  RequestError,
  useAccounts,
  useActivity,
  useActivityPage,
  useCategories,
  type Activity,
} from "@/lib/api/hooks";
import type { NumberFormat } from "@/lib/money/format";

const PAGE_SIZE = 25;
const PASSED_ON = [...FILTER_KEYS, "q", "sort", "order", "page", "deleted"];

export function TransactionsView(props: { numberFormat: NumberFormat; today: string }) {
  // Search, filters and page live in the address, so they survive a reload and can be saved.
  const params = useSearchParams();
  const pathname = usePathname();
  const deleted = params.get("deleted") === "true";
  const page = Math.max(1, Number(params.get("page")) || 1);
  const active = FILTER_KEYS.filter((key) => params.get(key)).length;
  const filtered = active > 0 || !!params.get("q");

  const [showFilters, setShowFilters] = useState(active > 0);
  const [quickAdd, setQuickAdd] = useState(false);
  const [selecting, setSelecting] = useState(false);
  // Tied to what was on screen when chosen: change the view and nothing hidden stays selected.
  const [selection, setSelection] = useState<{ view: string; items: Activity[] }>();

  const change = useCallback(
    (values: Record<string, string>) => {
      const next = new URLSearchParams(window.location.search);
      // Any change to what is shown starts again from the first page.
      if (!("page" in values)) next.delete("page");
      for (const [key, value] of Object.entries(values)) {
        if (value) next.set(key, value);
        else next.delete(key);
      }
      window.history.replaceState(null, "", next.size ? `${pathname}?${next}` : pathname);
    },
    [pathname],
  );
  const search = useCallback((q: string) => change({ q }), [change]);

  const query = new URLSearchParams({ pageSize: String(PAGE_SIZE) });
  for (const key of PASSED_ON) {
    const value = params.get(key);
    if (value) query.set(key, value);
  }
  const list = useActivityPage(query);
  const view = query.toString();
  const selected = selecting ? (selection?.view === view ? selection.items : []) : undefined;
  const trash = useActivity({ limit: 1, deleted: true });
  const accounts = useAccounts();
  const categories = useCategories();

  const total = list.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  // Deleting or recategorising can empty the last page.
  const beyond = !!list.data && !list.isPlaceholderData && page > pages;
  useEffect(() => {
    if (beyond) change({ page: pages > 1 ? String(pages) : "" });
  }, [beyond, pages, change]);

  const invalid =
    list.error instanceof RequestError && list.error.status === 422 ? list.error : undefined;
  const failed = accounts.isError || categories.isError || (list.isError && !invalid);
  const clear = () =>
    change(Object.fromEntries([...FILTER_KEYS, "q", "sort", "order"].map((key) => [key, ""])));
  const toggle = (item: Activity) => {
    const items = selected ?? [];
    setSelection({
      view,
      items: items.some((s) => s.id === item.id)
        ? items.filter((s) => s.id !== item.id)
        : [...items, item],
    });
  };
  const rows = accounts.data &&
    categories.data && {
      accounts: accounts.data,
      categories: categories.data,
      numberFormat: props.numberFormat,
      selection: selected ? { selected, toggle } : undefined,
    };

  return (
    <div className="space-y-5">
      <PageHeader
        title={deleted ? "Deleted transactions" : "Transactions"}
        description={
          deleted ? "Restore anything removed by mistake." : "Your income, spending and transfers."
        }
        back={deleted ? { href: "/transactions", label: "Back to transactions" } : undefined}
      >
        {!deleted && (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              aria-expanded={quickAdd}
              disabled={!accounts.data?.some((a) => !a.archived)}
              onClick={() => setQuickAdd((open) => !open)}
            >
              <Zap aria-hidden />
              Quick add
            </Button>
            <DialogLink
              href="/transactions/new"
              dialog={{ title: "Add transaction", content: <AddTransaction /> }}
              className={buttonClass()}
            >
              <Plus aria-hidden />
              Add transaction
            </DialogLink>
          </div>
        )}
      </PageHeader>

      {quickAdd && accounts.data && categories.data && (
        <QuickAdd accounts={accounts.data} categories={categories.data} />
      )}

      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-52 flex-1">
          <DebouncedInput
            label="Search"
            type="search"
            placeholder="Payee, note, category or account"
            maxLength={100}
            value={params.get("q") ?? ""}
            onSettled={search}
          />
        </div>
        <Button
          variant="secondary"
          aria-expanded={showFilters}
          onClick={() => setShowFilters((open) => !open)}
        >
          <SlidersHorizontal aria-hidden />
          {active ? `Filters (${active})` : "Filters"}
        </Button>
        {!deleted && (
          <Button
            variant="secondary"
            aria-pressed={!!selected}
            onClick={() => {
              setSelecting((on) => !on);
              setSelection(undefined);
            }}
          >
            <ListChecks aria-hidden />
            {selected ? "Done" : "Select"}
          </Button>
        )}
      </div>

      {showFilters && accounts.data && categories.data && (
        <Filters
          params={new URLSearchParams(params)}
          change={change}
          accounts={accounts.data}
          categories={categories.data}
          today={props.today}
          errors={invalid?.fields ?? {}}
        />
      )}

      {(filtered || total > 0) && !invalid && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <p aria-live="polite" className="text-muted-foreground">
            {list.data && (total === 1 ? "1 result" : `${total} results`)}
          </p>
          {filtered && (
            <button type="button" className="text-primary underline" onClick={clear}>
              Clear search and filters
            </button>
          )}
        </div>
      )}

      {failed ? (
        <LoadError retry={() => [list, accounts, categories].forEach((q) => void q.refetch())} />
      ) : invalid ? (
        <Card className="flex flex-wrap items-center justify-between gap-3">
          <Notice tone="error">{Object.values(invalid.fields ?? {})[0] ?? invalid.message}</Notice>
          <Button variant="secondary" onClick={clear}>
            Clear search and filters
          </Button>
        </Card>
      ) : !list.data || !rows ? (
        <ListSkeleton />
      ) : list.data.items.length === 0 ? (
        <Card>
          <EmptyState
            icon={filtered ? SearchX : deleted ? Trash2 : ArrowLeftRight}
            message={
              filtered
                ? "Nothing matches. Try fewer filters or a shorter search."
                : deleted
                  ? "Nothing has been deleted."
                  : "No transactions yet. Record what you spend and earn, and your balances follow."
            }
          />
        </Card>
      ) : (
        <div
          aria-busy={list.isPlaceholderData}
          className={`space-y-5 transition-opacity ${list.isPlaceholderData ? "opacity-60" : ""}`}
        >
          {params.get("sort") === "amount" ? (
            // Sorted by size, so grouping by day would scatter the order.
            <Card className="overflow-hidden p-0 sm:p-0">
              <TransactionRows {...rows} transactions={list.data.items} showDate />
            </Card>
          ) : (
            <TransactionList {...rows} transactions={list.data.items} />
          )}
        </div>
      )}

      {pages > 1 && !invalid && (
        <nav aria-label="Pages" className="flex items-center justify-center gap-3">
          <Button
            variant="secondary"
            disabled={page <= 1}
            onClick={() => change({ page: page > 2 ? String(page - 1) : "" })}
          >
            <ChevronLeft aria-hidden />
            Previous
          </Button>
          <span className="text-sm text-muted-foreground">
            Page {page} of {pages}
          </span>
          <Button
            variant="secondary"
            disabled={page >= pages}
            onClick={() => change({ page: String(page + 1) })}
          >
            Next
            <ChevronRight aria-hidden />
          </Button>
        </nav>
      )}

      {selected && categories.data && (
        <BulkBar
          selected={selected}
          categories={categories.data}
          onDone={() => setSelection(undefined)}
        />
      )}

      {!deleted && !!trash.data?.length && (
        <Link
          href="/transactions?deleted=true"
          className="inline-block text-sm text-primary underline"
        >
          Show deleted
        </Link>
      )}
    </div>
  );
}

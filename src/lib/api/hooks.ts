"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import type { listAccounts, summarizeAccounts } from "@/modules/accounts/service";
import type { listCategories } from "@/modules/categories/service";
import type { getOverview } from "@/modules/reports/service";
import type { listTransactions } from "@/modules/transactions/service";
import type { listTransfers } from "@/modules/transactions/transfers";
import { apiRequest } from "./client";

export type Account = Awaited<ReturnType<typeof listAccounts>>[number];
export type Category = Awaited<ReturnType<typeof listCategories>>[number];
export type Transaction = Awaited<ReturnType<typeof listTransactions>>[number];
export type Transfer = Awaited<ReturnType<typeof listTransfers>>[number];
/** One row of a list: income or an expense, or a transfer. */
export type Activity = Transaction | Transfer;
export const isTransfer = (item: Activity): item is Transfer => "fromAccountId" in item;
export type Summary = Awaited<ReturnType<typeof summarizeAccounts>>;
export type Overview = Awaited<ReturnType<typeof getOverview>>;

export class RequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

function useGet<T, R = T>(path: `/api/v1/${string}`, select?: (data: T) => R) {
  return useQuery({
    queryKey: [path],
    queryFn: async () => {
      const result = await apiRequest<T>("GET", path);
      if (!result.ok) throw new RequestError(result.status, result.message);
      return result.data;
    },
    select,
  });
}

export const useAccounts = () =>
  useGet("/api/v1/accounts?includeArchived=true", (data: { accounts: Account[] }) => data.accounts);

export const useCategories = () =>
  useGet(
    "/api/v1/categories?includeArchived=true",
    (data: { categories: Category[] }) => data.categories,
  );

type ActivityFilter = { limit: number; deleted?: boolean; accountId?: string };

function search({ limit, deleted, accountId }: ActivityFilter) {
  const query = new URLSearchParams({ limit: String(limit) });
  if (deleted) query.set("deleted", "true");
  if (accountId) query.set("accountId", accountId);
  return query;
}

const newestFirst = (a: Activity, b: Activity) =>
  b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt);

/**
 * The latest income, expenses and transfers together. Taking the newest `limit` of each and
 * then of the two combined gives the same rows as one combined list would.
 */
export function useActivity(filter: ActivityFilter) {
  const transactions = useGet(
    `/api/v1/transactions?${search(filter)}`,
    (data: { transactions: Transaction[] }) => data.transactions,
  );
  const transfers = useGet(
    `/api/v1/transfers?${search(filter)}`,
    (data: { transfers: Transfer[] }) => data.transfers,
  );
  return {
    data:
      transactions.data && transfers.data
        ? [...transactions.data, ...transfers.data].sort(newestFirst).slice(0, filter.limit)
        : undefined,
    isError: transactions.isError || transfers.isError,
    refetch: () => Promise.all([transactions.refetch(), transfers.refetch()]),
  };
}

export const useSummary = () => useGet<Summary>("/api/v1/accounts/summary");
export const useOverview = () => useGet<Overview>("/api/v1/reports/overview");

type Change = {
  method: "POST" | "PUT" | "PATCH" | "DELETE";
  path: `/api/v1/${string}`;
  body?: unknown;
};

/** A change to the vault. Anything on screen may depend on it, so everything is refetched. */
export function useApiMutation<T = unknown>() {
  const queryClient = useQueryClient();
  const router = useRouter();
  return useMutation({
    mutationFn: ({ method, path, body }: Change) => apiRequest<T>(method, path, body),
    // Returning the refetch keeps the mutation pending until the screen is current. A failed
    // change refetches too: what is on screen may be why it failed.
    onSuccess: async (result) => {
      if (!result.ok && result.status === 401) return router.push("/sign-in");
      await queryClient.invalidateQueries();
    },
  });
}

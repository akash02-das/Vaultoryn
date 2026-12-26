"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import type { listAccounts, summarizeAccounts } from "@/modules/accounts/service";
import type { listCategories } from "@/modules/categories/service";
import type { getOverview } from "@/modules/reports/service";
import type { listTransactions } from "@/modules/transactions/service";
import { apiRequest } from "./client";

export type Account = Awaited<ReturnType<typeof listAccounts>>[number];
export type Category = Awaited<ReturnType<typeof listCategories>>[number];
export type Transaction = Awaited<ReturnType<typeof listTransactions>>[number];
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

export const useTransactions = (filter: {
  limit: number;
  deleted?: boolean;
  accountId?: string;
}) => {
  const query = new URLSearchParams({ limit: String(filter.limit) });
  if (filter.deleted) query.set("deleted", "true");
  if (filter.accountId) query.set("accountId", filter.accountId);
  return useGet(
    `/api/v1/transactions?${query}`,
    (data: { transactions: Transaction[] }) => data.transactions,
  );
};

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

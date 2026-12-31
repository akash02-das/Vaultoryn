"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import type { listAccounts, summarizeAccounts } from "@/modules/accounts/service";
import type { getBudgets } from "@/modules/budgets/service";
import type { listCategories } from "@/modules/categories/service";
import type { getGoal, listGoals } from "@/modules/goals/service";
import type { listOwnRates, listRates } from "@/modules/rates/service";
import type { listRules, upcoming } from "@/modules/recurring/service";
import type { getOverview, getPeriodReport } from "@/modules/reports/service";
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

export type Rates = Awaited<ReturnType<typeof listRates>>;
export type OwnRate = Awaited<ReturnType<typeof listOwnRates>>[number];

export type Budgets = Awaited<ReturnType<typeof getBudgets>>;
export type Budget = Budgets["budgets"][number];

export type Report = Awaited<ReturnType<typeof getPeriodReport>>;

export type Goals = Awaited<ReturnType<typeof listGoals>>;
export type Goal = Goals["goals"][number];
export type GoalDetail = Awaited<ReturnType<typeof getGoal>>;

export type Rule = Awaited<ReturnType<typeof listRules>>["rules"][number];
export type Upcoming = Awaited<ReturnType<typeof upcoming>>;
export type Due = Upcoming["due"][number];

export class RequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
}

function useGet<T, R = T>(
  path: `/api/v1/${string}`,
  select?: (data: T) => R,
  keepPrevious = false,
  enabled = true,
) {
  return useQuery({
    enabled,
    placeholderData: keepPrevious ? keepPreviousData : undefined,
    queryKey: [path],
    queryFn: async () => {
      const result = await apiRequest<T>("GET", path);
      if (!result.ok) throw new RequestError(result.status, result.message, result.fields);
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

export type ActivityPage = { items: Activity[]; page: number; pageSize: number; total: number };
export type Payee = { payee: string; categoryId: string | null; accountId: string | null };

/** A page of the combined list. The last one stays on screen while the next loads. */
export const useActivityPage = (query: URLSearchParams) =>
  useGet<ActivityPage>(`/api/v1/activity?${query}`, undefined, true);

/** The latest few items, for panels that are not paged. */
export function useActivity(filter: { limit: number; deleted?: boolean; accountId?: string }) {
  const query = new URLSearchParams({ pageSize: String(filter.limit) });
  if (filter.deleted) query.set("deleted", "true");
  if (filter.accountId) query.set("accountId", filter.accountId);
  return useGet(`/api/v1/activity?${query}`, (data: ActivityPage) => data.items);
}

export const usePayees = () =>
  useGet("/api/v1/payees?limit=100", (data: { payees: Payee[] }) => data.payees);

export const useSummary = () => useGet<Summary>("/api/v1/accounts/summary");
export const useOverview = () => useGet<Overview>("/api/v1/reports/overview");

export const useRates = () => useGet<Rates>("/api/v1/rates");
export const useOwnRates = () =>
  useGet("/api/v1/rates/own", (data: { rates: OwnRate[] }) => data.rates);

export const useBudgets = (month?: string) =>
  useGet<Budgets>(month ? `/api/v1/budgets?month=${month}` : "/api/v1/budgets");

export const useGoals = (includeArchived = false) =>
  useGet<Goals>(includeArchived ? "/api/v1/goals?includeArchived=true" : "/api/v1/goals");
export const useGoal = (id: string) => useGet<GoalDetail>(`/api/v1/goals/${id}`);

export const useReport = (from?: string, to?: string) => {
  const query = new URLSearchParams();
  if (from) query.set("from", from);
  if (to) query.set("to", to);
  return useGet<Report>(`/api/v1/reports/period?${query}`);
};

/**
 * Records automatic recurring items that have fallen due, once each time the app is opened.
 * The recurring lists wait for it, so that it is this call which notices what was recorded and
 * can bring the rest of the screen up to date.
 */
export function useRecurringRun() {
  const queryClient = useQueryClient();
  const router = useRouter();
  return useQuery({
    queryKey: ["recurring-run"],
    staleTime: "static",
    gcTime: Infinity,
    queryFn: async () => {
      const result = await apiRequest<{ posted: number }>("POST", "/api/v1/recurring/run");
      if (!result.ok) throw new RequestError(result.status, result.message);
      if (result.data.posted > 0) {
        void queryClient.invalidateQueries();
        router.refresh();
      }
      return result.data;
    },
  });
}

export function useRules() {
  const run = useRecurringRun();
  return useGet("/api/v1/recurring", (data: { rules: Rule[] }) => data.rules, false, run.isFetched);
}

export function useUpcoming(days: number) {
  const run = useRecurringRun();
  return useGet<Upcoming>(
    `/api/v1/recurring/upcoming?days=${days}`,
    undefined,
    true,
    run.isFetched,
  );
}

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

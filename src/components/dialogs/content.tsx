"use client";

/** What goes inside each dialog: the page's own form, with its choices fetched here. */
import Link from "next/link";
import { AccountForm } from "@/components/accounts/account-form";
import { CategoryForm } from "@/components/categories/category-form";
import { GoalForm, type GoalValues } from "@/components/goals/goal-form";
import { RuleForm, type RuleValues } from "@/components/recurring/rule-form";
import { useVault } from "@/components/shell/vault";
import { toFormOptions, type Keep } from "@/components/transactions/form-options";
import { NewTransaction, type EntryType } from "@/components/transactions/new-transaction";
import {
  DeleteTransaction,
  RestoreTransaction,
} from "@/components/transactions/transaction-actions";
import { TransactionForm } from "@/components/transactions/transaction-form";
import { TransferForm } from "@/components/transactions/transfer-form";
import { ArchiveActions } from "@/components/ui/archive-actions";
import { Money } from "@/components/ui/money";
import { Notice } from "@/components/ui/notice";
import { Skeleton } from "@/components/ui/skeleton";
import {
  isTransfer,
  useAccounts,
  useCategories,
  type Account,
  type Activity,
  type Category,
} from "@/lib/api/hooks";
import { formatDate } from "@/lib/format-date";
import type { CategoryKind } from "@/modules/categories/types";
import {
  newAccount,
  newGoal,
  newRule,
  savingChoices,
  transactionDefaults,
  transferDefaults,
} from "./defaults";

/** Waits for the accounts and categories that the choices are made from. */
function WithChoices({
  children,
}: {
  children: (accounts: Account[], categories: Category[]) => React.ReactNode;
}) {
  const accounts = useAccounts();
  const categories = useCategories();
  if (accounts.data && categories.data) return children(accounts.data, categories.data);
  return (
    <div className="pb-5">
      {accounts.isError || categories.isError ? (
        <Notice tone="error">Could not load this. Check your connection.</Notice>
      ) : (
        <Skeleton aria-label="Loading" className="h-64" />
      )}
    </div>
  );
}

function NeedsAccount() {
  return (
    <p className="pb-5 text-sm text-muted-foreground">
      <Link href="/accounts/new" className="text-primary underline">
        Add an account
      </Link>{" "}
      first, so there is somewhere for the money to come from.
    </p>
  );
}

export function AddTransaction(props: {
  type?: EntryType;
  accountId?: string;
  toAccountId?: string;
}) {
  const { today } = useVault();
  return (
    <WithChoices>
      {(accounts, categories) => {
        const options = toFormOptions(accounts, categories);
        if (!options.accounts.length) return <NeedsAccount />;
        const known = (id?: string) => options.accounts.find((a) => a.id === id)?.id;
        return (
          <NewTransaction
            {...options}
            today={today}
            initialType={props.type ?? "expense"}
            accountId={
              known(props.accountId) ??
              (options.accounts.length === 1 ? options.accounts[0]!.id : "")
            }
            toAccountId={known(props.toAccountId) ?? ""}
          />
        );
      }}
    </WithChoices>
  );
}

export function EditActivity({ item }: { item: Activity }) {
  const { today, numberFormat } = useVault();
  const resource = isTransfer(item) ? "transfers" : "transactions";
  if (item.deleted) {
    return (
      <div className="space-y-4 pb-5">
        <p className="text-sm break-words">
          <Money value={item.amount} currency={item.currency} numberFormat={numberFormat} /> on{" "}
          {formatDate(item.date)}. It does not count towards any balance.
        </p>
        <RestoreTransaction id={item.id} resource={resource} />
      </div>
    );
  }
  const keep: Keep = isTransfer(item)
    ? { accountIds: [item.fromAccountId, item.toAccountId], categoryId: item.feeCategoryId }
    : { accountIds: [item.accountId], categoryId: item.categoryId };
  return (
    <WithChoices>
      {(accounts, categories) => {
        const options = toFormOptions(accounts, categories, keep);
        return (
          <>
            {isTransfer(item) ? (
              <TransferForm
                accounts={options.accounts}
                categories={options.categories.filter((c) => c.kind === "expense")}
                today={today}
                transferId={item.id}
                defaults={transferDefaults(item)}
              />
            ) : (
              <TransactionForm
                {...options}
                today={today}
                transactionId={item.id}
                defaults={transactionDefaults(item)}
              />
            )}
            <div className="border-t border-border py-4">
              <DeleteTransaction id={item.id} resource={resource} />
            </div>
          </>
        );
      }}
    </WithChoices>
  );
}

export function AddAccount() {
  const { today, baseCurrency } = useVault();
  return <AccountForm today={today} defaults={newAccount(baseCurrency, today)} />;
}

export function AddGoal() {
  const { today, baseCurrency } = useVault();
  return (
    <WithChoices>
      {(accounts) => (
        <GoalForm
          accounts={savingChoices(accounts)}
          today={today}
          defaults={newGoal(baseCurrency)}
        />
      )}
    </WithChoices>
  );
}

export function EditGoal({ goalId, defaults }: { goalId: string; defaults: GoalValues }) {
  const { today } = useVault();
  return (
    <WithChoices>
      {(accounts) => (
        <GoalForm
          goalId={goalId}
          accounts={savingChoices(accounts, defaults.accountId)}
          today={today}
          defaults={defaults}
        />
      )}
    </WithChoices>
  );
}

export function AddRule() {
  const { today } = useVault();
  return (
    <WithChoices>
      {(accounts, categories) => {
        const options = toFormOptions(accounts, categories);
        if (!options.accounts.length) return <NeedsAccount />;
        const only = options.accounts.length === 1 ? options.accounts[0]!.id : "";
        return <RuleForm {...options} defaults={newRule(today, only)} />;
      }}
    </WithChoices>
  );
}

export function EditRule({ ruleId, defaults }: { ruleId: string; defaults: RuleValues }) {
  return (
    <WithChoices>
      {(accounts, categories) => (
        <RuleForm
          {...toFormOptions(accounts, categories, {
            accountIds: [defaults.accountId, defaults.toAccountId],
            categoryId: defaults.categoryId || defaults.feeCategoryId,
          })}
          ruleId={ruleId}
          defaults={defaults}
        />
      )}
    </WithChoices>
  );
}

export function AddCategory({ kind, parentId }: { kind: CategoryKind; parentId?: string }) {
  return (
    <WithChoices>
      {(_accounts, categories) => {
        const parents = categories.filter(
          (c) => c.kind === kind && c.parentId === null && !c.archived,
        );
        const parent = parents.find((c) => c.id === parentId);
        return (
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
        );
      }}
    </WithChoices>
  );
}

export function EditCategory({ id }: { id: string }) {
  return (
    <WithChoices>
      {(_accounts, categories) => {
        const category = categories.find((c) => c.id === id);
        if (!category) return <p className="pb-5 text-sm">This category no longer exists.</p>;
        const parents = categories.filter(
          (c) =>
            c.kind === category.kind &&
            c.parentId === null &&
            c.id !== category.id &&
            (!c.archived || c.id === category.parentId),
        );
        return (
          <>
            {category.archived && (
              <p className="mb-4 text-sm text-warning">This category is archived.</p>
            )}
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
            <div className="border-t border-border py-4">
              <ArchiveActions
                path={`/api/v1/categories/${category.id}`}
                listHref={`/settings/categories?kind=${category.kind}`}
                noun="category"
                archived={category.archived}
                archiveMessage="It and its subcategories are hidden. You can restore them."
                deleteMessage="This cannot be undone."
              />
            </div>
          </>
        );
      }}
    </WithChoices>
  );
}

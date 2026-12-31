"use client";

import { useId, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Combobox, Input } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { useApiMutation, usePayees, type Account, type Category } from "@/lib/api/hooks";

const empty = { payee: "", amount: "", accountId: "", categoryId: "" };

/**
 * Today's expense in as few steps as possible: a known payee brings its category and account,
 * leaving only the amount. The form stays open for the next one.
 */
export function QuickAdd(props: { accounts: Account[]; categories: Category[] }) {
  const listId = useId();
  const payees = usePayees();
  const { mutateAsync, isPending } = useApiMutation();
  const accounts = props.accounts.filter((a) => !a.archived);
  const categories = props.categories.filter((c) => c.kind === "expense" && !c.archived);
  const onlyAccount = accounts.length === 1 ? accounts[0]!.id : "";
  const [values, setValues] = useState({ ...empty, accountId: onlyAccount });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string>();
  // Kept until a save succeeds, so that retrying records it once.
  const key = useRef<string | undefined>(undefined);
  const form = useRef<HTMLFormElement>(null);
  const currency = accounts.find((a) => a.id === values.accountId)?.currency;

  const set = (changes: Partial<typeof empty>) => setValues((v) => ({ ...v, ...changes }));

  function payeeChanged(payee: string) {
    const known = payees.data?.find((p) => p.payee.toLowerCase() === payee.trim().toLowerCase());
    set({
      payee,
      ...(known?.categoryId ? { categoryId: known.categoryId } : {}),
      ...(known?.accountId ? { accountId: known.accountId } : {}),
    });
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const missing = {
      ...(values.amount.trim() ? {} : { amount: "Enter an amount" }),
      ...(values.accountId ? {} : { accountId: "Choose an account" }),
      ...(values.categoryId ? {} : { categoryId: "Choose a category" }),
    };
    setErrors(missing);
    setError(undefined);
    if (Object.keys(missing).length) return;

    key.current ??= globalThis.crypto?.randomUUID?.();
    const result = await mutateAsync({
      method: "POST",
      path: "/api/v1/transactions",
      body: {
        type: "expense",
        payee: values.payee,
        amount: values.amount.trim(),
        accountId: values.accountId,
        categoryId: values.categoryId,
        idempotencyKey: key.current,
      },
    });
    if (!result.ok) {
      if (result.fields) setErrors(result.fields);
      if (result.status === 409) {
        key.current = undefined;
        setError("An earlier attempt was already saved. Check the list before adding it again.");
      } else if (!result.fields) setError(result.message);
      return;
    }
    key.current = undefined;
    toast.success("Transaction saved");
    setValues({ ...empty, accountId: values.accountId });
    form.current?.querySelector("input")?.focus();
  }

  return (
    <Card>
      <form ref={form} aria-label="Quick add" onSubmit={submit} noValidate className="space-y-4">
        {error && <Notice tone="error">{error}</Notice>}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Input
            label="Paid to"
            list={listId}
            maxLength={100}
            autoComplete="off"
            autoFocus
            value={values.payee}
            onChange={(e) => payeeChanged(e.target.value)}
          />
          <datalist id={listId}>
            {payees.data?.map((p) => (
              <option key={p.payee} value={p.payee} />
            ))}
          </datalist>
          <Input
            label={currency ? `Amount (${currency})` : "Amount"}
            inputMode="decimal"
            autoComplete="off"
            placeholder="0"
            value={values.amount}
            error={errors.amount}
            onChange={(e) => set({ amount: e.target.value })}
          />
          <Combobox
            label="Account"
            placeholder="Choose an account"
            value={values.accountId}
            error={errors.accountId ?? errors.date}
            onChange={(accountId) => set({ accountId })}
            options={accounts.map((a) => ({ value: a.id, label: a.name }))}
          />
          <Combobox
            label="Category"
            placeholder="Choose a category"
            value={values.categoryId}
            error={errors.categoryId}
            onChange={(categoryId) => set({ categoryId })}
            options={categories.map((c) => ({
              value: c.id,
              label: c.parentId ? `— ${c.name}` : c.name,
            }))}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">
            An expense dated today. Use Add transaction for anything else.
          </p>
          <Button type="submit" disabled={isPending}>
            Save expense
          </Button>
        </div>
      </form>
    </Card>
  );
}

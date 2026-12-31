"use client";

import { FormActions, useDialog, useUnsavedChanges } from "@/components/ui/form-dialog";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { FormCombobox, Input } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { ReadyFieldset } from "@/components/ui/ready-fieldset";
import { useApiMutation, type Budget, type Category } from "@/lib/api/hooks";
import type { CurrencyCode } from "@/lib/money/currencies";
import { parseAmount } from "@/lib/money/parse";

type Values = { categoryId: string; amount: string; rollover: boolean };

const schema = (currency: CurrencyCode) =>
  z
    .object({
      categoryId: z.string().min(1, "Choose a category"),
      amount: z.string().max(32),
      rollover: z.boolean(),
    })
    .superRefine(({ amount }, context) => {
      const result = parseAmount(amount, currency);
      const message = !result.ok
        ? result.error
        : result.minor <= 0n
          ? "Enter an amount above zero"
          : undefined;
      if (message) context.addIssue({ code: "custom", path: ["amount"], message });
    });

/** Expense categories, each subcategory after its parent. */
function options(categories: Category[], keptId?: string) {
  // The list arrives in the person's own order.
  const usable = categories.filter((c) => c.kind === "expense" && (!c.archived || c.id === keptId));
  return usable
    .filter((c) => !c.parentId)
    .flatMap((parent) => [
      { id: parent.id, label: parent.name },
      ...usable
        .filter((c) => c.parentId === parent.id)
        .map((c) => ({ id: c.id, label: `${parent.name} › ${c.name}` })),
    ]);
}

export function BudgetForm(props: {
  month: string;
  currency: CurrencyCode;
  categories: Category[];
  budgets: Budget[];
  /** The budget being changed, if any. */
  editing?: Budget;
}) {
  const { editing } = props;
  const { mutateAsync } = useApiMutation();
  const [error, setError] = useState<string>();
  const form = useForm<Values>({
    resolver: zodResolver(schema(props.currency)),
    defaultValues: {
      categoryId: editing?.categoryId ?? "",
      // A limit entered in an earlier base currency is retyped in this one.
      amount: editing && editing.currency === props.currency ? editing.amount : "",
      rollover: editing?.rollover ?? false,
    },
  });
  const { errors, isSubmitting } = form.formState;
  const dialog = useDialog();
  useUnsavedChanges(form.formState.isDirty);
  const categoryId = useWatch({ control: form.control, name: "categoryId" });
  const replaces = !editing && props.budgets.some((b) => b.categoryId === categoryId);

  const submit = form.handleSubmit(async (values) => {
    setError(undefined);
    const result = await mutateAsync({
      method: "PUT",
      path: "/api/v1/budgets",
      body: { ...values, month: props.month },
    });
    if (result.ok) {
      toast.success("Budget saved");
      dialog?.close();
      return;
    }
    const { categoryId, amount } = result.fields ?? {};
    if (categoryId) form.setError("categoryId", { message: categoryId });
    if (amount) form.setError("amount", { message: amount });
    if (!categoryId && !amount) setError(result.message);
  });

  return (
    <form method="post" onSubmit={submit} noValidate>
      <ReadyFieldset className="space-y-4">
        {error && <Notice tone="error">{error}</Notice>}
        <FormCombobox
          control={form.control}
          name="categoryId"
          label="Category"
          placeholder="Choose a category"
          disabled={!!editing}
          hint={replaces ? "This category already has a budget. Saving replaces it." : undefined}
          options={options(props.categories, editing?.categoryId).map((o) => ({
            value: o.id,
            label: o.label,
          }))}
        />
        <Input
          label={`Monthly limit (${props.currency})`}
          inputMode="decimal"
          autoComplete="off"
          error={errors.amount?.message}
          {...form.register("amount")}
        />
        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            className="mt-0.5 size-4 accent-primary"
            {...form.register("rollover")}
          />
          <span>
            Roll over what is left
            <span className="block text-muted-foreground">
              Adds last month&apos;s unused amount. Needs a budget in each month.
            </span>
          </span>
        </label>
        <FormActions
          submit={editing ? "Save changes" : "Add budget"}
          busy={isSubmitting}
          cancelHref="/budgets"
        />
      </ReadyFieldset>
    </form>
  );
}

"use client";

import { AddTransaction } from "@/components/dialogs/content";
import { DialogLink } from "@/components/ui/form-dialog";
import { useState } from "react";
import { toast } from "sonner";
import { GoalFigures } from "@/components/goals/goal-figures";
import { Button, buttonClass } from "@/components/ui/button";
import { Card, Panel } from "@/components/ui/card";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Input, Select } from "@/components/ui/field";
import { Money } from "@/components/ui/money";
import { Notice } from "@/components/ui/notice";
import { ListSkeleton, LoadError } from "@/components/ui/query-state";
import { useApiMutation, useGoal, type GoalDetail } from "@/lib/api/hooks";
import { formatDate } from "@/lib/format-date";
import { parseAmount } from "@/lib/money/parse";
import type { NumberFormat } from "@/lib/money/format";

/** Where a goal stands, and the money set aside for it. */
export function GoalProgress({ id, numberFormat }: { id: string; numberFormat: NumberFormat }) {
  const goal = useGoal(id);
  if (goal.isError) return <LoadError retry={() => void goal.refetch()} />;
  if (!goal.data) return <ListSkeleton rows={2} />;
  const data = goal.data;

  return (
    <>
      <Card>
        <GoalFigures goal={data} numberFormat={numberFormat} />
      </Card>
      {data.accountId ? (
        !data.archived && (
          <DialogLink
            href={`/transactions/new?type=transfer&to=${data.accountId}`}
            dialog={{
              title: "Add transaction",
              content: <AddTransaction type="transfer" toAccountId={data.accountId} />,
            }}
            className={buttonClass("secondary")}
          >
            Transfer money into the account
          </DialogLink>
        )
      ) : (
        <Contributions goal={data} numberFormat={numberFormat} />
      )}
    </>
  );
}

function Contributions({ goal, numberFormat }: { goal: GoalDetail; numberFormat: NumberFormat }) {
  const { mutateAsync, isPending } = useApiMutation();
  const [direction, setDirection] = useState<"add" | "take">("add");
  const [amount, setAmount] = useState("");
  const [notes, setNotes] = useState("");
  const [amountError, setAmountError] = useState<string>();
  const [error, setError] = useState<string>();
  // One key per entry, so that a repeated submission is recorded once.
  const [key, setKey] = useState(() => globalThis.crypto?.randomUUID?.());

  async function add(event: React.FormEvent) {
    event.preventDefault();
    setError(undefined);
    const parsed = parseAmount(amount, goal.currency);
    const problem = !parsed.ok
      ? parsed.error
      : parsed.minor <= 0n
        ? "Enter an amount above zero"
        : undefined;
    setAmountError(problem);
    if (problem) return;
    const result = await mutateAsync({
      method: "POST",
      path: `/api/v1/goals/${goal.id}/contributions`,
      body: {
        amount: `${direction === "take" ? "-" : ""}${amount.trim()}`,
        notes,
        idempotencyKey: key,
      },
    });
    if (!result.ok) {
      if (result.fields?.amount) return setAmountError(result.fields.amount);
      return setError(result.message);
    }
    toast.success(direction === "take" ? "Taken back" : "Set aside");
    setAmount("");
    setNotes("");
    setKey(globalThis.crypto?.randomUUID?.());
  }

  async function remove(contributionId: string) {
    setError(undefined);
    const result = await mutateAsync({
      method: "DELETE",
      path: `/api/v1/goals/${goal.id}/contributions/${contributionId}`,
    });
    if (result.ok) toast.success("Entry removed");
    else setError(Object.values(result.fields ?? {})[0] ?? result.message);
  }

  return (
    <Panel
      title="Set aside"
      description="A note of what you have put by. No money moves between accounts."
    >
      {error && <Notice tone="error">{error}</Notice>}
      {!goal.archived && (
        <form method="post" onSubmit={add} noValidate className="space-y-4">
          <Select
            label="What happened"
            value={direction}
            onChange={(value) => setDirection(value as "add" | "take")}
            options={[
              { value: "add", label: "I set money aside" },
              { value: "take", label: "I took some back" },
            ]}
          />
          <Input
            label={`Amount (${goal.currency})`}
            inputMode="decimal"
            autoComplete="off"
            value={amount}
            error={amountError}
            onChange={(e) => setAmount(e.target.value)}
          />
          <Input
            label="Note (optional)"
            maxLength={1000}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <div className="flex justify-end">
            <Button type="submit" disabled={isPending}>
              Save entry
            </Button>
          </div>
        </form>
      )}
      {goal.contributions.length > 0 && (
        <ul aria-label="Entries" className="divide-y divide-border text-sm">
          {goal.contributions.map((entry) => (
            <li key={entry.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{formatDate(entry.date)}</span>
                {entry.notes && (
                  <span className="block break-words text-muted-foreground">{entry.notes}</span>
                )}
              </span>
              <Money
                value={entry.amount}
                currency={goal.currency}
                numberFormat={numberFormat}
                className="font-semibold"
              />
              <ConfirmButton
                label="Remove"
                title="Remove this entry?"
                message="Use this for a mistake. To record money taken out, add it as taken back."
                disabled={isPending}
                onConfirm={() => void remove(entry.id)}
              />
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

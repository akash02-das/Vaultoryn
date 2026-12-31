"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/card";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Notice } from "@/components/ui/notice";
import { useApiMutation } from "@/lib/api/hooks";
import { formatDate } from "@/lib/format-date";

type Occurrence = {
  dueDate: string;
  status: "pending" | "posted" | "skipped";
  transactionDeleted: boolean;
};

const label = (o: Occurrence) =>
  o.status === "pending"
    ? "Waiting"
    : o.status === "skipped"
      ? "Skipped"
      : o.transactionDeleted
        ? "Recorded, then deleted"
        : "Recorded";

export function RuleHistory({
  ruleId,
  occurrences,
}: {
  ruleId: string;
  occurrences: Occurrence[];
}) {
  const router = useRouter();
  const { mutateAsync, isPending } = useApiMutation();
  const [error, setError] = useState<string>();

  async function reopen(dueDate: string) {
    setError(undefined);
    const result = await mutateAsync({
      method: "POST",
      path: `/api/v1/recurring/${ruleId}/reopen`,
      body: { dueDate },
    });
    if (!result.ok) return setError(result.message);
    toast.success("Waiting for you again");
    router.refresh();
  }

  async function remove() {
    setError(undefined);
    const result = await mutateAsync({ method: "DELETE", path: `/api/v1/recurring/${ruleId}` });
    if (!result.ok) return setError(result.message);
    toast.success("Rule deleted");
    router.push("/recurring");
    router.refresh();
  }

  return (
    <>
      {error && <Notice tone="error">{error}</Notice>}
      <Panel title="History">
        {occurrences.length ? (
          <ul aria-label="History" className="divide-y divide-border text-sm">
            {occurrences.map((o) => (
              <li key={o.dueDate} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                <span className="font-medium">{formatDate(o.dueDate)}</span>
                <span className="flex-1 text-muted-foreground">{label(o)}</span>
                {(o.status === "skipped" || o.transactionDeleted) && (
                  <Button
                    variant="secondary"
                    disabled={isPending}
                    onClick={() => reopen(o.dueDate)}
                  >
                    Undo<span className="sr-only"> {formatDate(o.dueDate)}</span>
                  </Button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Nothing has fallen due yet.</p>
        )}
      </Panel>
      <ConfirmButton
        destructive
        label="Delete rule"
        title="Delete this rule?"
        message="Nothing more will fall due. Transactions it already recorded are kept."
        disabled={isPending}
        onConfirm={() => void remove()}
      />
    </>
  );
}

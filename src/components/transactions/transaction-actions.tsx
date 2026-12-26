"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { apiRequest } from "@/lib/api/client";

function useAction() {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [refreshing, startRefresh] = useTransition();

  async function run(method: "POST" | "DELETE", path: `/api/v1/${string}`, next: string) {
    setBusy(true);
    setError(undefined);
    const result = await apiRequest(method, path);
    setBusy(false);
    if (!result.ok) {
      if (result.status === 401) return router.push("/sign-in");
      // A restore can be refused, for example if the account's opening date has moved.
      return setError(Object.values(result.fields ?? {})[0] ?? result.message);
    }
    startRefresh(() => {
      router.push(next);
      router.refresh();
    });
  }
  return { run, error, disabled: busy || refreshing };
}

/** No "are you sure?": the list offers Undo straight afterwards. */
export function DeleteTransaction({ id }: { id: string }) {
  const { run, error, disabled } = useAction();
  return (
    <div className="space-y-3">
      {error && <Notice tone="error">{error}</Notice>}
      <Button
        variant="secondary"
        disabled={disabled}
        onClick={() => run("DELETE", `/api/v1/transactions/${id}`, `/transactions?removed=${id}`)}
      >
        Delete
      </Button>
    </div>
  );
}

export function RestoreTransaction({ id, label }: { id: string; label: string }) {
  const { run, error, disabled } = useAction();
  return (
    <div className="space-y-3">
      {error && <Notice tone="error">{error}</Notice>}
      <Button
        variant="secondary"
        disabled={disabled}
        onClick={() => run("POST", `/api/v1/transactions/${id}/restore`, "/transactions")}
      >
        {label}
      </Button>
    </div>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Notice } from "@/components/ui/notice";
import { apiRequest } from "@/lib/api/client";

export function AccountActions({ id, archived }: { id: string; archived: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [refreshing, startRefresh] = useTransition();

  async function run(method: "POST" | "DELETE", path: `/api/v1/${string}`) {
    setBusy(true);
    setError(undefined);
    const result = await apiRequest(method, path);
    setBusy(false);
    if (!result.ok) {
      if (result.status === 401) router.push("/sign-in");
      else setError(result.message);
      return;
    }
    startRefresh(() => {
      if (method === "DELETE") router.push("/accounts");
      router.refresh();
    });
  }

  const disabled = busy || refreshing;
  return (
    <div className="space-y-3">
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex flex-wrap gap-2">
        {archived ? (
          <Button
            variant="secondary"
            disabled={disabled}
            onClick={() => run("POST", `/api/v1/accounts/${id}/restore`)}
          >
            Restore
          </Button>
        ) : (
          <ConfirmButton
            label="Archive"
            title="Archive this account?"
            message="It is hidden and left out of net worth. Its history is kept and you can restore it."
            disabled={disabled}
            onConfirm={() => run("POST", `/api/v1/accounts/${id}/archive`)}
          />
        )}
        <ConfirmButton
          label="Delete"
          title="Delete this account?"
          message="This cannot be undone. Only accounts with no transactions can be deleted."
          disabled={disabled}
          onConfirm={() => run("DELETE", `/api/v1/accounts/${id}`)}
        />
      </div>
    </div>
  );
}

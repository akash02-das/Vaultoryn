"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Notice } from "@/components/ui/notice";
import { apiRequest } from "@/lib/api/client";

export function ArchiveActions(props: {
  /** API path of the item. */
  path: `/api/v1/${string}`;
  /** Where to go once it is deleted. */
  listHref: string;
  /** What the item is called, such as "account". */
  noun: string;
  archived: boolean;
  archiveMessage: string;
  deleteMessage: string;
}) {
  const { path, noun, archived } = props;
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
      if (method === "DELETE") router.push(props.listHref);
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
            onClick={() => run("POST", `${path}/restore`)}
          >
            Restore
          </Button>
        ) : (
          <ConfirmButton
            label="Archive"
            title={`Archive this ${noun}?`}
            message={props.archiveMessage}
            disabled={disabled}
            onConfirm={() => run("POST", `${path}/archive`)}
          />
        )}
        <ConfirmButton
          label="Delete"
          title={`Delete this ${noun}?`}
          message={props.deleteMessage}
          disabled={disabled}
          onConfirm={() => run("DELETE", path)}
        />
      </div>
    </div>
  );
}

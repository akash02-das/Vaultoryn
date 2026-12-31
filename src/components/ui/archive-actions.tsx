"use client";

import { useDialog } from "@/components/ui/form-dialog";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Notice } from "@/components/ui/notice";
import { useApiMutation } from "@/lib/api/hooks";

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
  const dialog = useDialog();
  const [error, setError] = useState<string>();
  const { mutateAsync, isPending } = useApiMutation();
  const [refreshing, startRefresh] = useTransition();
  const Noun = noun.charAt(0).toUpperCase() + noun.slice(1);

  async function run(method: "POST" | "DELETE", path: `/api/v1/${string}`, done: string) {
    setError(undefined);
    const result = await mutateAsync({ method, path });
    if (!result.ok) return setError(result.message);
    toast.success(`${Noun} ${done}`);
    startRefresh(() => {
      if (dialog) dialog.close();
      else if (method === "DELETE") router.push(props.listHref);
      router.refresh();
    });
  }

  const disabled = isPending || refreshing;
  return (
    <div className="space-y-3">
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex flex-wrap gap-2">
        {archived ? (
          <Button
            variant="secondary"
            disabled={disabled}
            onClick={() => run("POST", `${path}/restore`, "restored")}
          >
            Restore
          </Button>
        ) : (
          <ConfirmButton
            label="Archive"
            title={`Archive this ${noun}?`}
            message={props.archiveMessage}
            disabled={disabled}
            onConfirm={() => run("POST", `${path}/archive`, "archived")}
          />
        )}
        <ConfirmButton
          destructive
          label="Delete"
          title={`Delete this ${noun}?`}
          message={props.deleteMessage}
          disabled={disabled}
          onConfirm={() => run("DELETE", path, "deleted")}
        />
      </div>
    </div>
  );
}

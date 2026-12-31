"use client";

import { useDialog } from "@/components/ui/form-dialog";
import { useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { apiRequest } from "@/lib/api/client";
import { useApiMutation } from "@/lib/api/hooks";

const NOUNS = { transactions: "Transaction", transfers: "Transfer" };
type Target = { id: string; resource?: keyof typeof NOUNS };

/** No "are you sure?": Undo is offered straight afterwards. */
export function DeleteTransaction({ id, resource = "transactions" }: Target) {
  const noun = NOUNS[resource];
  const router = useRouter();
  const dialog = useDialog();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string>();
  const [deleted, setDeleted] = useState(false);
  const { mutateAsync, isPending } = useApiMutation();

  // Runs from the toast, after this button has left the screen.
  async function undo() {
    const result = await apiRequest("POST", `/api/v1/${resource}/${id}/restore`);
    if (!result.ok) return toast.error(Object.values(result.fields ?? {})[0] ?? result.message);
    await queryClient.invalidateQueries();
    toast.success(`${noun} restored`);
  }

  async function remove() {
    setError(undefined);
    const result = await mutateAsync({ method: "DELETE", path: `/api/v1/${resource}/${id}` });
    if (!result.ok) return setError(result.message);
    setDeleted(true);
    toast(`${noun} deleted`, { duration: 10_000, action: { label: "Undo", onClick: undo } });
    if (dialog) dialog.close();
    else router.push("/transactions");
    router.refresh();
  }

  return (
    <div className="space-y-3">
      {error && <Notice tone="error">{error}</Notice>}
      <Button variant="destructive" disabled={isPending || deleted} onClick={remove}>
        <Trash2 aria-hidden />
        Delete
      </Button>
    </div>
  );
}

export function RestoreTransaction({ id, resource = "transactions" }: Target) {
  const noun = NOUNS[resource];
  const router = useRouter();
  const dialog = useDialog();
  const [error, setError] = useState<string>();
  const { mutateAsync, isPending } = useApiMutation();

  async function restore() {
    setError(undefined);
    const result = await mutateAsync({
      method: "POST",
      path: `/api/v1/${resource}/${id}/restore`,
    });
    // A restore can be refused, for example if the account's opening date has moved.
    if (!result.ok) return setError(Object.values(result.fields ?? {})[0] ?? result.message);
    toast.success(`${noun} restored`);
    if (dialog) dialog.close();
    else router.push("/transactions");
    router.refresh();
  }

  return (
    <div className="space-y-3">
      {error && <Notice tone="error">{error}</Notice>}
      <Button variant="secondary" disabled={isPending} onClick={restore}>
        Restore
      </Button>
    </div>
  );
}

"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { useApiMutation } from "@/lib/api/hooks";

export function AddDefaultsButton() {
  const [error, setError] = useState<string>();
  const { mutateAsync, isPending } = useApiMutation();

  async function add() {
    setError(undefined);
    const result = await mutateAsync({ method: "POST", path: "/api/v1/categories/defaults" });
    if (result.ok) toast.success("Default categories added");
    else setError(result.message);
  }

  return (
    <div className="space-y-2">
      {error && <Notice tone="error">{error}</Notice>}
      <Button variant="secondary" disabled={isPending} onClick={add}>
        Add default categories
      </Button>
      <p className="text-xs text-muted-foreground">
        Adds any you are missing. Your own are not changed.
      </p>
    </div>
  );
}

"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { isTransfer, useApiMutation, type Activity, type Category } from "@/lib/api/hooks";

export function BulkBar(props: {
  selected: Activity[];
  categories: Category[];
  onDone: () => void;
}) {
  const [categoryId, setCategoryId] = useState("");
  const [error, setError] = useState<string>();
  const { mutateAsync, isPending } = useApiMutation<{ updated: number }>();
  const first = props.selected[0];
  const kind = first && !isTransfer(first) ? first.type : undefined;
  const choices = props.categories.filter((c) => c.kind === kind && !c.archived);
  const chosen = choices.find((c) => c.id === categoryId)?.id ?? "";

  async function apply() {
    setError(undefined);
    const result = await mutateAsync({
      method: "POST",
      path: "/api/v1/transactions/bulk-category",
      body: { ids: props.selected.map((item) => item.id), categoryId: chosen },
    });
    if (!result.ok) return setError(Object.values(result.fields ?? {})[0] ?? result.message);
    toast.success(
      result.data.updated === 1
        ? "1 category changed"
        : `${result.data.updated} categories changed`,
    );
    props.onDone();
  }

  return (
    <Card className="sticky bottom-20 z-10 space-y-3 md:bottom-4">
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex flex-wrap items-end gap-3">
        <p role="status" className="basis-full text-sm font-medium">
          {props.selected.length} selected
          {!props.selected.length && ". Transfers have no category to change."}
        </p>
        <div className="min-w-48 flex-1">
          <Select
            label="New category"
            value={chosen}
            disabled={!kind}
            onChange={(e) => setCategoryId(e.target.value)}
          >
            <option value="" disabled>
              Choose a category
            </option>
            {choices.map((c) => (
              <option key={c.id} value={c.id}>
                {c.parentId ? `— ${c.name}` : c.name}
              </option>
            ))}
          </Select>
        </div>
        <Button disabled={!chosen || isPending} onClick={apply}>
          Change category
        </Button>
      </div>
    </Card>
  );
}

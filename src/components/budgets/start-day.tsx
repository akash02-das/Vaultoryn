"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/card";
import { Select } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { ReadyFieldset } from "@/components/ui/ready-fieldset";
import { useApiMutation } from "@/lib/api/hooks";

const ordinal = new Intl.PluralRules("en", { type: "ordinal" });
const SUFFIX: Record<string, string> = { one: "st", two: "nd", few: "rd", other: "th" };

export function StartDay({ current }: { current: number }) {
  const router = useRouter();
  const [day, setDay] = useState(current);
  const [error, setError] = useState<string>();
  const { mutateAsync, isPending } = useApiMutation();

  async function save() {
    setError(undefined);
    const result = await mutateAsync({
      method: "PATCH",
      path: "/api/v1/vault",
      body: { monthStartDay: day },
    });
    if (!result.ok) return setError(result.message);
    toast.success("Start day saved");
    router.refresh();
  }

  return (
    <Panel title="Budget month" description="Set it to your salary day if that suits you better.">
      {error && <Notice tone="error">{error}</Notice>}
      <ReadyFieldset className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <Select
            label="Starts on day"
            value={day}
            onChange={(event) => setDay(Number(event.target.value))}
          >
            {Array.from({ length: 28 }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n}
                {SUFFIX[ordinal.select(n)]}
              </option>
            ))}
          </Select>
        </div>
        <Button variant="secondary" disabled={day === current || isPending} onClick={save}>
          Save
        </Button>
      </ReadyFieldset>
    </Panel>
  );
}

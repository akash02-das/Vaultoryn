"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Panel } from "@/components/ui/card";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Select } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { ReadyFieldset } from "@/components/ui/ready-fieldset";
import { useApiMutation } from "@/lib/api/hooks";
import { CURRENCIES, CURRENCY_CODES, type CurrencyCode } from "@/lib/money/currencies";

export function BaseCurrency({ current }: { current: CurrencyCode }) {
  const router = useRouter();
  const [chosen, setChosen] = useState(current);
  const [error, setError] = useState<string>();
  const { mutateAsync, isPending } = useApiMutation();

  async function change() {
    setError(undefined);
    const result = await mutateAsync({
      method: "PATCH",
      path: "/api/v1/vault",
      body: { baseCurrency: chosen },
    });
    if (!result.ok) return setError(result.message);
    toast.success(`Totals are now in ${chosen}`);
    router.refresh();
  }

  return (
    <Panel title="Base currency" description="Net worth and totals are shown in this currency.">
      {error && <Notice tone="error">{error}</Notice>}
      <ReadyFieldset className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1 basis-56">
          <Select
            label="Show totals in"
            value={chosen}
            onChange={(event) => setChosen(event.target.value as CurrencyCode)}
          >
            {CURRENCY_CODES.map((code) => (
              <option key={code} value={code}>
                {code}: {CURRENCIES[code].name}
              </option>
            ))}
          </Select>
        </div>
        <ConfirmButton
          label="Change currency"
          title={`Show totals in ${chosen}?`}
          message={`Your accounts and transactions stay as they are; only totals are worked out again. Rates you set yourself against ${current} will not be used until you switch back.`}
          disabled={chosen === current || isPending}
          onConfirm={change}
        />
      </ReadyFieldset>
    </Panel>
  );
}

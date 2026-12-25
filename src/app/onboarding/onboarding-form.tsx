"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import {
  CURRENCIES,
  CURRENCY_CODES,
  DEFAULT_CURRENCY,
  type CurrencyCode,
} from "@/lib/money/currencies";
import { formatMoney, type NumberFormat } from "@/lib/money/format";
import { createVaultAction, type CreateVaultState } from "./actions";

export function OnboardingForm({ defaultName }: { defaultName: string }) {
  const [state, action, pending] = useActionState<CreateVaultState, FormData>(
    createVaultAction,
    {},
  );
  // Controlled, so choices survive the form reset React performs after an action.
  const [name, setName] = useState(defaultName);
  const [currency, setCurrency] = useState<CurrencyCode>(DEFAULT_CURRENCY);
  const [numberFormat, setNumberFormat] = useState<NumberFormat>("south_asian");
  const sample = 125000n * 10n ** BigInt(CURRENCIES[currency].decimals);

  return (
    <form action={action} className="space-y-4">
      {state.error && <Notice tone="error">{state.error}</Notice>}
      <Input
        label="Vault name"
        name="name"
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <Select
        label="Base currency"
        name="baseCurrency"
        value={currency}
        onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
      >
        {CURRENCY_CODES.map((code) => (
          <option key={code} value={code}>
            {code}: {CURRENCIES[code].name}
          </option>
        ))}
      </Select>
      <Select
        label="Number format"
        name="numberFormat"
        value={numberFormat}
        onChange={(e) => setNumberFormat(e.target.value as NumberFormat)}
      >
        <option value="south_asian">South Asian (lakh, crore)</option>
        <option value="international">International (thousand, million)</option>
      </Select>
      <p className="text-sm text-muted">
        Preview:{" "}
        <span className="tabular-nums text-foreground">
          {formatMoney(sample, currency, { numberFormat })}
        </span>
      </p>
      <Button type="submit" disabled={pending} className="w-full">
        Create vault
      </Button>
    </form>
  );
}

"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { apiRequest } from "@/lib/api/client";
import { CURRENCIES, CURRENCY_CODES, DEFAULT_CURRENCY } from "@/lib/money/currencies";
import { formatMoney } from "@/lib/money/format";
import { createVaultSchema, type CreateVaultInput } from "@/modules/vaults/validation";

type Values = z.output<typeof createVaultSchema>;

export function OnboardingForm() {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const form = useForm<CreateVaultInput, unknown, Values>({
    resolver: zodResolver(createVaultSchema),
    defaultValues: { name: "", baseCurrency: DEFAULT_CURRENCY, numberFormat: "south_asian" },
  });
  const { errors, isSubmitting } = form.formState;
  const [currency = DEFAULT_CURRENCY, numberFormat = "south_asian"] = useWatch({
    control: form.control,
    name: ["baseCurrency", "numberFormat"],
  });
  const sample = 125000n * 10n ** BigInt(CURRENCIES[currency].decimals);

  const submit = form.handleSubmit(async (values) => {
    setError(undefined);
    const result = await apiRequest("POST", "/api/v1/vault", values);
    // 409: the vault already exists, for example created in another tab.
    if (result.ok || result.status === 409) {
      router.push("/dashboard");
      router.refresh();
    } else if (result.status === 401) {
      router.push("/sign-in");
    } else {
      setError(result.message);
    }
  });

  return (
    <form method="post" onSubmit={submit} noValidate className="space-y-4">
      {error && <Notice tone="error">{error}</Notice>}
      <Input label="Vault name" error={errors.name?.message} {...form.register("name")} />
      <Select label="Base currency" {...form.register("baseCurrency")}>
        {CURRENCY_CODES.map((code) => (
          <option key={code} value={code}>
            {code}: {CURRENCIES[code].name}
          </option>
        ))}
      </Select>
      <Select label="Number format" {...form.register("numberFormat")}>
        <option value="south_asian">South Asian (lakh, crore)</option>
        <option value="international">International (thousand, million)</option>
      </Select>
      <p className="text-sm text-muted-foreground">
        Preview:{" "}
        <span className="tabular-nums text-foreground">
          {formatMoney(sample, currency, { numberFormat })}
        </span>
      </p>
      <Button type="submit" disabled={isSubmitting} className="w-full">
        Create vault
      </Button>
    </form>
  );
}

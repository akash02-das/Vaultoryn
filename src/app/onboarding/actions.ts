"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { createVault } from "@/modules/vaults/service";
import { createVaultSchema } from "@/modules/vaults/validation";

export type CreateVaultState = { error?: string };

export async function createVaultAction(
  _state: CreateVaultState,
  formData: FormData,
): Promise<CreateVaultState> {
  const user = await requireUser();
  const parsed = createVaultSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check your choices" };
  await createVault(user.id, parsed.data);
  redirect("/dashboard");
}

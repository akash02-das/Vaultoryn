import { notFound } from "next/navigation";
import { z } from "zod";
import { requireVault } from "@/lib/session";
import { DomainError } from "@/lib/errors";
import { getAccount } from "@/modules/accounts/service";

/** The signed-in user's account, or the 404 page. Another user's ID is simply not found. */
export async function loadAccount(params: Promise<{ id: string }>) {
  const { user, vault } = await requireVault();
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  try {
    return { vault, account: await getAccount(user.id, id.data) };
  } catch (error) {
    if (error instanceof DomainError && error.kind === "not_found") notFound();
    throw error;
  }
}

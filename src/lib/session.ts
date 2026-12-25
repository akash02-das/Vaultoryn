import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getVault } from "@/modules/vaults/service";
import { auth } from "./auth";

export const getSession = cache(async () => auth.api.getSession({ headers: await headers() }));

export async function requireUser() {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  return session.user;
}

/** Call in every signed-in page: layouts do not re-run on client-side navigation. */
export const requireVault = cache(async () => {
  const user = await requireUser();
  const vault = await getVault(user.id);
  if (!vault) redirect("/onboarding");
  return { user, vault };
});

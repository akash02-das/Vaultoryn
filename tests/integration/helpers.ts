import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { withVault } from "@/lib/db/tenant";
import { categories, user } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { createVault } from "@/modules/vaults/service";

export const ORIGIN = new URL(process.env.BETTER_AUTH_URL!).origin;
export const PASSWORD = "correct horse battery";

/** Creates a verified user and returns the cookie a browser would hold after signing in. */
export async function signedInUser(email: string) {
  await auth.api.signUpEmail({ body: { name: "Test", email, password: PASSWORD } });
  await db.update(user).set({ emailVerified: true }).where(eq(user.email, email));
  const { headers } = await auth.api.signInEmail({
    body: { email, password: PASSWORD },
    returnHeaders: true,
  });
  return headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");
}

export function request(
  path: string,
  options: {
    method?: string;
    cookie?: string;
    origin?: string | null;
    body?: unknown;
    raw?: string;
  } = {},
) {
  const { method = "GET", cookie, origin = ORIGIN, body, raw } = options;
  const headers = new Headers();
  if (cookie) headers.set("cookie", cookie);
  if (origin && method !== "GET") headers.set("origin", origin);
  const payload = raw ?? (body === undefined ? undefined : JSON.stringify(body));
  if (payload !== undefined) headers.set("content-type", "application/json");
  return new Request(`${ORIGIN}${path}`, { method, headers, body: payload });
}

export type Person = { id: string; cookie: string };

/** A signed-in user, with a vault unless told otherwise. */
export async function person(email: string, vault = true): Promise<Person> {
  const cookie = await signedInUser(email);
  const [row] = await db.select({ id: user.id }).from(user).where(eq(user.email, email));
  if (vault) await createVault(row!.id, { name: email });
  return { id: row!.id, cookie };
}

/** For tests that need to begin without the default categories. */
export async function clearCategories(userId: string) {
  await withVault(userId, (tx) => tx.delete(categories));
}

/** The second argument Next.js gives a `[id]` route. */
export const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

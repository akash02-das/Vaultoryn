import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { user } from "@/lib/db/schema";
import { eq } from "drizzle-orm";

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

import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const sent: { to: string; subject: string; text: string }[] = [];
vi.hoisted(() => {
  // Production settings, so rate limiting and the breach check are both active.
  Object.assign(process.env, {
    NODE_ENV: "production",
    PASSWORD_BREACH_CHECK: "true",
    ALLOWED_SIGNUP_EMAILS: "",
  });
});
vi.mock("@/lib/mail", () => ({
  sendMail: async (mail: (typeof sent)[number]) => void sent.push(mail),
}));

import { auth } from "@/lib/auth";
import { db, pool } from "@/lib/db";
import { rateLimit, user } from "@/lib/db/schema";
import { apiDocsEnabled } from "@/lib/env";
import { ORIGIN, PASSWORD, signedInUser } from "./helpers";

const breached = "password123456";

// Stands in for api.pwnedpasswords.com, which lists the rest of each matching SHA-1 hash.
const realFetch = globalThis.fetch;
vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
  const url = input instanceof Request ? input.url : String(input);
  if (!url.includes("api.pwnedpasswords.com")) return realFetch(input, init);
  const suffix = createHash("sha1").update(breached).digest("hex").toUpperCase().slice(5);
  return new Response(`${suffix}:42`, { headers: { "content-type": "text/plain" } });
});

const call = (path: string, ip: string, body?: unknown, cookie?: string) =>
  auth.handler(
    new Request(`${ORIGIN}/api/auth${path}`, {
      method: body ? "POST" : "GET",
      headers: {
        origin: ORIGIN,
        "content-type": "application/json",
        "x-forwarded-for": ip,
        ...(cookie && { cookie }),
      },
      body: body ? JSON.stringify(body) : undefined,
    }),
  );

beforeEach(async () => {
  sent.length = 0;
  await db.delete(rateLimit);
});
afterAll(() => pool.end());

describe("security", () => {
  it("limits repeated sign-in attempts from one address", async () => {
    const attempt = () =>
      call("/sign-in/email", "203.0.113.5", { email: "no@example.test", password: "wrong-guess" });
    const statuses = [];
    for (let i = 0; i < 5; i++) statuses.push((await attempt()).status);
    expect(statuses.slice(0, 3)).toEqual([401, 401, 401]);
    expect(statuses.slice(3)).toEqual([429, 429]);
  });

  it("rejects a password known from a breach", async () => {
    const response = await call("/sign-up/email", "203.0.113.6", {
      name: "Weak",
      email: "weak@example.test",
      password: breached,
    });
    expect(response.status).toBe(400);
    expect((await response.json()).code).toBe("PASSWORD_COMPROMISED");
    expect(await db.select().from(user).where(eq(user.email, "weak@example.test"))).toEqual([]);
  });

  it("signs out every device at once", async () => {
    const phone = await signedInUser("devices@example.test");
    const second = await auth.api.signInEmail({
      body: { email: "devices@example.test", password: PASSWORD },
      returnHeaders: true,
    });
    const laptop = second.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");

    expect((await call("/revoke-sessions", "203.0.113.7", {}, phone)).status).toBe(200);
    for (const cookie of [phone, laptop]) {
      expect(await auth.api.getSession({ headers: new Headers({ cookie }) })).toBeNull();
    }
  });

  it("rejects invalid and expired links", async () => {
    const reset = await call("/reset-password", "203.0.113.8", {
      token: "not-a-token",
      newPassword: "a long enough password",
    });
    expect(reset.status).toBe(400);
    expect((await call("/verify-email?token=junk", "203.0.113.8")).status).toBe(401);

    await auth.api.signUpEmail({
      body: { name: "Late", email: "late@example.test", password: PASSWORD },
    });
    const link = sent.at(-1)!.text.match(/https?:\/\/\S+/)![0];
    vi.useFakeTimers({ now: Date.now() + 2 * 60 * 60 * 1000, toFake: ["Date"] });
    const expired = await call(
      `/verify-email?token=${new URL(link).searchParams.get("token")}`,
      "203.0.113.8",
    );
    vi.useRealTimers();
    expect(expired.status).toBe(401);
  });

  it("keeps API documentation off in production by default", () => {
    expect(apiDocsEnabled).toBe(false);
  });
});

import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { user } from "@/lib/db/schema";

const sent: { to: string; subject: string; text: string }[] = [];
// Hoisted: settings are read once, when the first import loads them.
vi.hoisted(() => {
  process.env.ALLOWED_SIGNUP_EMAILS = "carol@example.test";
  process.env.PASSWORD_BREACH_CHECK = "false";
});
vi.mock("@/lib/mail", () => ({
  sendMail: async (mail: (typeof sent)[number]) => void sent.push(mail),
}));

const { auth } = await import("@/lib/auth");

const carol = { name: "Carol", email: "carol@example.test", password: "correct horse battery" };
const link = () => new URL(sent.at(-1)!.text.match(/https?:\/\/\S+/)![0]);

beforeEach(() => void (sent.length = 0));

describe("authentication", () => {
  it("requires verification before sign-in", async () => {
    await auth.api.signUpEmail({ body: carol });
    expect(sent[0]?.subject).toMatch(/Verify your email/);
    const token = link().searchParams.get("token")!;

    await expect(auth.api.signInEmail({ body: carol })).rejects.toMatchObject({
      body: { code: "EMAIL_NOT_VERIFIED" },
    });

    await auth.api.verifyEmail({ query: { token } });
    expect(await auth.api.signInEmail({ body: carol })).toHaveProperty("token");
  });

  it("does not reveal that an address is registered", async () => {
    await expect(auth.api.signUpEmail({ body: carol })).resolves.toBeDefined();
    expect(sent.at(-1)?.subject).toMatch(/already have/);
  });

  it("resets the password and signs out existing sessions", async () => {
    const before = await auth.api.signInEmail({ body: carol, returnHeaders: true });
    const cookie = before.headers.getSetCookie().join("; ");

    await auth.api.requestPasswordReset({
      body: { email: carol.email, redirectTo: "/reset-password" },
    });
    const token = link().pathname.split("/").pop()!;
    await auth.api.resetPassword({ body: { newPassword: "another long password", token } });

    expect(await auth.api.getSession({ headers: new Headers({ cookie }) })).toBeNull();
    await expect(auth.api.signInEmail({ body: carol })).rejects.toBeDefined();
  });

  // The response may look like success (so addresses cannot be probed), but nothing is created.
  it("creates nothing for addresses outside the invite list", async () => {
    const outsider = { ...carol, email: "mallory@example.test" };
    await auth.api.signUpEmail({ body: outsider }).catch(() => {});
    const rows = await db.select().from(user).where(eq(user.email, outsider.email));
    expect(rows).toEqual([]);
    expect(sent).toEqual([]);
  });
});

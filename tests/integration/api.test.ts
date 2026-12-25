import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.PASSWORD_BREACH_CHECK = "false";
  process.env.ALLOWED_SIGNUP_EMAILS = "";
});
vi.mock("@/lib/mail", () => ({ sendMail: async () => {} }));

import * as currencies from "@/app/api/v1/currencies/route";
import * as me from "@/app/api/v1/me/route";
import * as preferences from "@/app/api/v1/preferences/route";
import * as vault from "@/app/api/v1/vault/route";
import { pool } from "@/lib/db";
import { request, signedInUser } from "./helpers";

let dina: string;
let omar: string;

beforeAll(async () => {
  dina = await signedInUser("dina@example.test");
  omar = await signedInUser("omar@example.test");
});
afterAll(() => pool.end());

const post = (cookie: string, body: unknown) =>
  vault.POST(request("/api/v1/vault", { method: "POST", cookie, body }));
const patch = (cookie: string, body: unknown) =>
  vault.PATCH(request("/api/v1/vault", { method: "PATCH", cookie, body }));
const read = async (cookie: string) =>
  (await vault.GET(request("/api/v1/vault", { cookie }))).json();

describe("access", () => {
  it.each([
    ["GET me", me.GET, "GET", "/api/v1/me"],
    ["GET vault", vault.GET, "GET", "/api/v1/vault"],
    ["POST vault", vault.POST, "POST", "/api/v1/vault"],
    ["PATCH vault", vault.PATCH, "PATCH", "/api/v1/vault"],
    ["GET preferences", preferences.GET, "GET", "/api/v1/preferences"],
    ["PATCH preferences", preferences.PATCH, "PATCH", "/api/v1/preferences"],
    ["GET currencies", currencies.GET, "GET", "/api/v1/currencies"],
  ])("%s needs a session", async (_name, route, method, path) => {
    const response = await route(request(path, { method }));
    expect(response.status).toBe(401);
  });

  it.each([null, "https://evil.example"])("refuses a change from origin %s", async (origin) => {
    const response = await vault.POST(
      request("/api/v1/vault", { method: "POST", cookie: dina, origin, body: { name: "x" } }),
    );
    expect(response.status).toBe(403);
  });
});

describe("a new user", () => {
  it("starts with nothing", async () => {
    const body = await (await me.GET(request("/api/v1/me", { cookie: dina }))).json();
    expect(body).toMatchObject({ email: "dina@example.test", hasVault: false });
    expect((await vault.GET(request("/api/v1/vault", { cookie: dina }))).status).toBe(404);
    expect((await patch(dina, { name: "x" })).status).toBe(404);
  });
});

describe("request validation", () => {
  it.each([
    ["no name", {}],
    ["blank name", { name: "  " }],
    ["unknown currency", { name: "x", baseCurrency: "XXX" }],
    ["unknown field", { name: "x", userId: "someone" }],
  ])("rejects %s", async (_name, body) => {
    const response = await post(dina, body);
    expect(response.status).toBe(422);
    expect((await response.json()).error.code).toBe("VALIDATION_FAILED");
  });

  it("rejects broken JSON, other content types and oversized bodies", async () => {
    const send = (raw: string) =>
      vault.POST(request("/api/v1/vault", { method: "POST", cookie: dina, raw }));
    expect((await send("{")).status).toBe(400);
    expect((await send(JSON.stringify({ name: "x".repeat(70_000) }))).status).toBe(413);

    const form = request("/api/v1/vault", { method: "POST", cookie: dina, raw: "name=x" });
    form.headers.set("content-type", "application/x-www-form-urlencoded");
    expect((await vault.POST(form)).status).toBe(415);
  });
});

describe("vaults and preferences", () => {
  it("creates one vault, BDT unless chosen otherwise", async () => {
    const created = await post(dina, { name: "Dina" });
    expect(created.status).toBe(201);
    expect(await created.json()).toMatchObject({
      name: "Dina",
      baseCurrency: "BDT",
      timezone: "Asia/Dhaka",
      role: "owner",
    });
    expect((await post(dina, { name: "Second" })).status).toBe(409);
  });

  it("creates only one vault when two requests race", async () => {
    const results = await Promise.all([post(omar, { name: "A" }), post(omar, { name: "B" })]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
  });

  it("updates only the caller's vault", async () => {
    const response = await patch(omar, { name: "Omar", baseCurrency: "USD", timezone: "UTC" });
    expect(await response.json()).toMatchObject({ name: "Omar", baseCurrency: "USD" });
    expect(await read(dina)).toMatchObject({ name: "Dina", baseCurrency: "BDT" });
  });

  it.each([{}, { timezone: "Mars/Olympus" }, { role: "owner" }])(
    "rejects patch %j",
    async (body) => {
      expect((await patch(dina, body)).status).toBe(422);
    },
  );

  it("keeps preferences per user", async () => {
    const changed = await preferences.PATCH(
      request("/api/v1/preferences", {
        method: "PATCH",
        cookie: omar,
        body: { numberFormat: "international" },
      }),
    );
    expect(await changed.json()).toEqual({ numberFormat: "international" });
    const other = await preferences.GET(request("/api/v1/preferences", { cookie: dina }));
    expect(await other.json()).toEqual({ numberFormat: "south_asian" });
  });

  it("lists currencies and forbids caching", async () => {
    const response = await currencies.GET(request("/api/v1/currencies", { cookie: dina }));
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect((await response.json()).currencies).toHaveLength(20);
  });
});

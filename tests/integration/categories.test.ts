import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.PASSWORD_BREACH_CHECK = "false";
  process.env.ALLOWED_SIGNUP_EMAILS = "";
});
vi.mock("@/lib/mail", () => ({ sendMail: async () => {} }));

import * as archive from "@/app/api/v1/categories/[id]/archive/route";
import * as defaults from "@/app/api/v1/categories/defaults/route";
import * as restore from "@/app/api/v1/categories/[id]/restore/route";
import * as one from "@/app/api/v1/categories/[id]/route";
import * as order from "@/app/api/v1/categories/order/route";
import * as list from "@/app/api/v1/categories/route";
import { pool } from "@/lib/db";
import { categories } from "@/lib/db/schema";
import { withVault } from "@/lib/db/tenant";
import { DEFAULT_CATEGORIES } from "@/modules/categories/defaults";
import { clearCategories, ctx, person, request, type Person } from "./helpers";

type Category = { id: string; name: string; parentId: string | null; archived: boolean };

let mina: Person;
let tariq: Person;
let novault: Person;

beforeAll(async () => {
  mina = await person("mina@example.test");
  tariq = await person("tariq@example.test");
  novault = await person("cat-novault@example.test", false);
  // The tests below build their own trees.
  await clearCategories(mina.id);
  await clearCategories(tariq.id);
});
afterAll(() => pool.end());

const url = (path = "") => `/api/v1/categories${path}`;
const send = (user: Person, method: string, path: string, body?: unknown) =>
  request(url(path), { method, cookie: user.cookie, body });

const create = (user: Person, body: object) => list.POST(send(user, "POST", "", body));
const read = (user: Person, id: string) => one.GET(send(user, "GET", `/${id}`), ctx(id));
const patch = (user: Person, id: string, body: object) =>
  one.PATCH(send(user, "PATCH", `/${id}`, body), ctx(id));
const remove = (user: Person, id: string) => one.DELETE(send(user, "DELETE", `/${id}`), ctx(id));
const archived = (user: Person, id: string) =>
  archive.POST(send(user, "POST", `/${id}/archive`), ctx(id));
const restored = (user: Person, id: string) =>
  restore.POST(send(user, "POST", `/${id}/restore`), ctx(id));
const reorder = (user: Person, body: object) => order.PUT(send(user, "PUT", "/order", body));

async function all(user: Person, query = ""): Promise<Category[]> {
  return (await (await list.GET(send(user, "GET", query))).json()).categories;
}
const names = async (user: Person, query = "") => (await all(user, query)).map((c) => c.name);

async function added(user: Person, name: string, extra: object = {}): Promise<Category> {
  const response = await create(user, { name, kind: "expense", ...extra });
  expect(response.status).toBe(201);
  return response.json();
}

const fails = async (response: Response, status: number, code: string) => {
  expect(response.status).toBe(status);
  expect((await response.json()).error.code).toBe(code);
};

let food: Category;
let groceries: Category;
let transport: Category;
let salary: Category;

describe("categories", () => {
  it("can be emptied completely", async () => {
    expect(await all(mina)).toEqual([]);
    await fails(await create(novault, { name: "x", kind: "expense" }), 404, "VAULT_NOT_FOUND");
  });

  it("builds a two-level tree, each parent followed by its children", async () => {
    salary = await added(mina, "Salary", { kind: "income" });
    food = await added(mina, "Food", { icon: "utensils", color: "orange" });
    transport = await added(mina, "Transport");
    groceries = await added(mina, "Groceries", { parentId: food.id });
    await added(mina, "Eating out", { parentId: food.id });

    expect(food).toMatchObject({ icon: "utensils", color: "orange", parentId: null });
    expect(transport).toMatchObject({ icon: "tag", color: "gray" });
    expect(await names(mina, "?kind=expense")).toEqual([
      "Food",
      "Groceries",
      "Eating out",
      "Transport",
    ]);
    expect(await names(mina)).toEqual(["Food", "Groceries", "Eating out", "Transport", "Salary"]);
  });

  it.each([
    ["no name", { kind: "expense" }],
    ["unknown kind", { name: "x", kind: "saving" }],
    ["unknown icon", { name: "x", kind: "expense", icon: "rocket" }],
    ["unknown colour", { name: "x", kind: "expense", color: "#ff0000" }],
    ["unknown field", { name: "x", kind: "expense", position: 1 }],
    ["missing parent", { name: "x", kind: "expense", parentId: crypto.randomUUID() }],
  ])("rejects %s", async (_case, body) => {
    await fails(await create(mina, body), 422, "VALIDATION_FAILED");
  });

  it("keeps the tree two levels deep and of one kind", async () => {
    const nested = { name: "x", kind: "expense", parentId: groceries.id };
    await fails(await create(mina, nested), 422, "VALIDATION_FAILED");
    await fails(
      await create(mina, { name: "x", kind: "income", parentId: food.id }),
      422,
      "VALIDATION_FAILED",
    );
    // Food has children, so it cannot move under another category, nor under itself.
    await fails(await patch(mina, food.id, { parentId: transport.id }), 422, "VALIDATION_FAILED");
    await fails(await patch(mina, food.id, { parentId: food.id }), 422, "VALIDATION_FAILED");
    expect((await patch(mina, food.id, { kind: "income" })).status).toBe(422);
  });

  it("allows a name once beside its siblings, ignoring case", async () => {
    await fails(await create(mina, { name: "FOOD", kind: "expense" }), 409, "CATEGORY_NAME_TAKEN");
    // The same name is fine under another parent, or as income.
    const nested = await added(mina, "Food", { parentId: transport.id });
    const income = await added(mina, "Food", { kind: "income" });
    await remove(mina, nested.id);
    await remove(mina, income.id);
  });

  it("renames, restyles and moves", async () => {
    const taxi = await added(mina, "Cab");
    const changed = await patch(mina, taxi.id, {
      name: "Taxi",
      color: "blue",
      parentId: transport.id,
    });
    expect(await changed.json()).toMatchObject({ name: "Taxi", parentId: transport.id });
    const out = await patch(mina, taxi.id, { parentId: null });
    expect((await out.json()).parentId).toBeNull();
    // Moving to the top level puts it last.
    expect(await names(mina, "?kind=expense")).toEqual([
      "Food",
      "Groceries",
      "Eating out",
      "Transport",
      "Taxi",
    ]);
    expect((await remove(mina, taxi.id)).status).toBe(204);
    expect((await read(mina, taxi.id)).status).toBe(404);
  });

  it("reorders a group only when the whole group is listed", async () => {
    const group = { kind: "expense", parentId: null };
    const response = await reorder(mina, { ...group, ids: [transport.id, food.id] });
    expect(response.status).toBe(200);
    expect(await names(mina, "?kind=expense")).toEqual([
      "Transport",
      "Food",
      "Groceries",
      "Eating out",
    ]);
    for (const ids of [
      [food.id],
      [food.id, food.id],
      [food.id, transport.id, salary.id],
      [food.id, groceries.id],
    ]) {
      await fails(await reorder(mina, { ...group, ids }), 422, "VALIDATION_FAILED");
    }
  });

  it("archives a parent with its children, and restores them together", async () => {
    const eatingOut = (await all(mina)).find((c) => c.name === "Eating out")!;
    // Archived on its own first, so restoring the parent must leave it archived.
    await archived(mina, eatingOut.id);
    await archived(mina, food.id);
    expect(await names(mina, "?kind=expense")).toEqual(["Transport"]);
    expect(await names(mina, "?kind=expense&includeArchived=true")).toHaveLength(4);
    await fails(await restored(mina, groceries.id), 409, "PARENT_ARCHIVED");
    await fails(
      await create(mina, { name: "x", kind: "expense", parentId: food.id }),
      422,
      "VALIDATION_FAILED",
    );

    expect((await restored(mina, food.id)).status).toBe(200);
    expect(await names(mina, "?kind=expense")).toEqual(["Transport", "Food", "Groceries"]);
  });

  it("will not restore over a newer category of the same name", async () => {
    await archived(mina, transport.id);
    const replacement = await added(mina, "Transport");
    await fails(await restored(mina, transport.id), 409, "CATEGORY_NAME_TAKEN");
    await remove(mina, replacement.id);
    expect((await restored(mina, transport.id)).status).toBe(200);
  });

  it("will not delete a category that has subcategories", async () => {
    await fails(await remove(mina, food.id), 409, "CATEGORY_HAS_SUBCATEGORIES");
  });

  it("cannot be made three levels deep by simultaneous moves", async () => {
    const [a, b, c] = [await added(mina, "A"), await added(mina, "B"), await added(mina, "C")];
    await Promise.all([
      patch(mina, a.id, { parentId: b.id }),
      patch(mina, b.id, { parentId: c.id }),
    ]);
    const rows = await all(mina);
    const parentOf = new Map(rows.map((r) => [r.id, r.parentId]));
    for (const row of rows) {
      if (row.parentId) expect(parentOf.get(row.parentId)).toBeNull();
    }
  });
});

describe("default categories", () => {
  const addDefaults = (user: Person) => defaults.POST(send(user, "POST", "/defaults"));
  const expected = DEFAULT_CATEGORIES.map((c) => c.name);
  let nadia: Person;

  beforeAll(async () => {
    nadia = await person("nadia@example.test");
  });

  it("come with a new vault, each one deletable", async () => {
    expect(await names(nadia)).toEqual(expected);
    for (const category of await all(nadia)) {
      expect((await remove(nadia, category.id)).status).toBe(204);
    }
    expect(await all(nadia)).toEqual([]);
  });

  it("can be added again without touching or duplicating the user's own", async () => {
    const mine = await added(nadia, "FOOD", { color: "teal" });
    const salary = await added(nadia, "Salary", { kind: "income" });
    await archived(nadia, salary.id);

    expect((await addDefaults(nadia)).status).toBe(200);
    expect((await addDefaults(nadia)).status).toBe(200);
    const after = await all(nadia, "?includeArchived=true");
    expect(after).toHaveLength(DEFAULT_CATEGORIES.length);
    expect(after[0]).toMatchObject({ id: mine.id, name: "FOOD", color: "teal" });
    expect(after.find((c) => c.id === salary.id)).toMatchObject({ archived: true });
  });

  it("are not duplicated by simultaneous requests", async () => {
    await clearCategories(nadia.id);
    await Promise.all([addDefaults(nadia), addDefaults(nadia), addDefaults(nadia)]);
    expect(await names(nadia)).toEqual(expected);
  });

  it("need a vault and our own origin", async () => {
    await fails(await addDefaults(novault), 404, "VAULT_NOT_FOUND");
    const forged = request(url("/defaults"), {
      method: "POST",
      cookie: nadia.cookie,
      origin: "https://evil.example",
    });
    expect((await defaults.POST(forged)).status).toBe(403);
  });
});

describe("isolation between users", () => {
  it("hides another user's categories from every operation", async () => {
    for (const response of [
      await read(tariq, food.id),
      await patch(tariq, food.id, { name: "Taken" }),
      await remove(tariq, food.id),
      await archived(tariq, food.id),
      await restored(tariq, food.id),
    ]) {
      expect(response.status).toBe(404);
    }
    const under = { name: "x", kind: "expense", parentId: food.id };
    await fails(await create(tariq, under), 422, "VALIDATION_FAILED");
    await fails(
      await reorder(tariq, { kind: "expense", parentId: null, ids: [food.id] }),
      422,
      "VALIDATION_FAILED",
    );
    expect(await all(tariq)).toEqual([]);
    expect((await (await read(mina, food.id)).json()).name).toBe("Food");
  });

  it("is enforced by the database for a forged parent", async () => {
    await expect(
      withVault(tariq.id, (tx, { vaultId }) =>
        tx
          .insert(categories)
          .values({ vaultId, parentId: food.id, kind: "expense", name: "x", position: 0 }),
      ),
    ).rejects.toMatchObject({ cause: { code: "23503" } });
  });
});

describe("requests", () => {
  it("needs a session, our origin and a real id", async () => {
    expect((await list.GET(request(url()))).status).toBe(401);
    const forged = request(url("/order"), {
      method: "PUT",
      cookie: mina.cookie,
      origin: "https://evil.example",
      body: {},
    });
    expect((await order.PUT(forged)).status).toBe(403);
    expect((await read(mina, "nope")).status).toBe(404);
  });
});

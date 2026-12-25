import { readdirSync } from "node:fs";
import path from "node:path";
import SwaggerParser from "@apidevtools/swagger-parser";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/mail", () => ({ sendMail: async () => {} }));

import { buildOpenApiDocument, contracts } from "@/lib/api/openapi";
import { auth } from "@/lib/auth";
import { DISABLED_AUTH_PATHS } from "@/lib/auth-paths";
import { ORIGIN, request } from "./helpers";

const root = path.resolve("src/app/api/v1");
const routeFiles = readdirSync(root, { recursive: true, encoding: "utf8" }).filter((file) =>
  file.endsWith("route.ts"),
);

describe("API documentation", () => {
  it("is a valid OpenAPI document", async () => {
    const document = JSON.parse(JSON.stringify(await buildOpenApiDocument()));
    await expect(SwaggerParser.validate(document)).resolves.toBeDefined();
  });

  it("lists exactly the endpoints that exist", async () => {
    const implemented: string[] = [];
    for (const file of routeFiles) {
      const exports = await import(path.join(root, file));
      const url = `/api/v1/${path.dirname(file).replace(/\[(\w+)\]/g, "{$1}")}`;
      for (const method of ["GET", "POST", "PUT", "PATCH", "DELETE"]) {
        if (method in exports) implemented.push(`${method} ${url}`);
      }
    }
    const documented = contracts.map((c) => `${c.method.toUpperCase()} ${c.path}`);
    expect(implemented.sort()).toEqual(documented.sort());
  });

  it("includes sign-up and sign-in", async () => {
    const { paths } = await buildOpenApiDocument();
    expect(Object.keys(paths)).toEqual(
      expect.arrayContaining(["/api/auth/sign-up/email", "/api/auth/sign-in/email"]),
    );
  });

  it.each(DISABLED_AUTH_PATHS)("turns off %s", async (disabled) => {
    const method = disabled === "/reference" || disabled.startsWith("/open-api") ? "GET" : "POST";
    const response = await auth.handler(
      request(`/api/auth${disabled}`, { method, origin: ORIGIN }),
    );
    expect(response.status).toBe(404);
  });
});

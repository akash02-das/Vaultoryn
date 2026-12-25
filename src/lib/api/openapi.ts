import { z } from "zod";
import { auth } from "@/lib/auth";
import { DISABLED_AUTH_PATHS } from "@/lib/auth-paths";
import { env } from "@/lib/env";
import { vaultContracts } from "@/modules/vaults/contracts";
import { errorSchema } from "./errors";
import type { Contract } from "./contract";

/** Add each new module's contracts here. A test fails if a route is missing. */
export const contracts: Contract[] = [...vaultContracts];

// Technical redirects with nothing to try by hand.
const HIDDEN_AUTH_PATHS = ["/callback/{id}", "/ok", "/error"];

function jsonSchema(schema: z.ZodType, io: "input" | "output") {
  const result: Record<string, unknown> = z.toJSONSchema(schema, { io });
  delete result.$schema;
  return result;
}

const json = (schema: object) => ({ "application/json": { schema } });

function operation(contract: Contract) {
  const errors: Record<number, string | false | undefined> = {
    401: "`UNAUTHENTICATED`: sign in first",
    ...(contract.method !== "get" && {
      403: "`BAD_ORIGIN`: the request did not come from this site",
    }),
    ...(contract.body && {
      400: "`INVALID_JSON`",
      413: "`PAYLOAD_TOO_LARGE`",
      415: "`UNSUPPORTED_MEDIA_TYPE`",
      422: "`VALIDATION_FAILED`: see `fields`",
    }),
    500: "`INTERNAL`",
    ...contract.errors,
  };
  return {
    tags: [contract.tag],
    summary: contract.summary,
    description: contract.description,
    security: [{ sessionCookie: [] }],
    ...(contract.body && {
      requestBody: { required: true, content: json(jsonSchema(contract.body, "input")) },
    }),
    responses: {
      [contract.status ?? 200]: {
        description: "Success",
        content: json(jsonSchema(contract.response, "output")),
      },
      ...Object.fromEntries(
        Object.entries(errors)
          .filter(([, description]) => description)
          .map(([status, description]) => [
            status,
            { description, content: json(jsonSchema(errorSchema, "output")) },
          ]),
      ),
    },
  };
}

export async function buildOpenApiDocument() {
  const library = await auth.api.generateOpenAPISchema();
  const paths: Record<string, Record<string, unknown>> = {};

  for (const [path, operations] of Object.entries(library.paths)) {
    if (DISABLED_AUTH_PATHS.includes(path) || HIDDEN_AUTH_PATHS.includes(path)) continue;
    paths[`/api/auth${path}`] = Object.fromEntries(
      Object.entries(operations as Record<string, object>).map(([method, details]) => [
        method,
        { ...details, tags: ["Authentication"], security: [] },
      ]),
    );
  }
  for (const contract of contracts) {
    (paths[contract.path] ??= {})[contract.method] = operation(contract);
  }

  return {
    openapi: "3.1.1",
    info: {
      title: "Vaultoryn API",
      version: "0.1.0",
      description:
        "To try protected endpoints, first run **POST /api/auth/sign-in/email**. Your browser keeps the session cookie and sends it with every later request.",
    },
    servers: [{ url: new URL(env.BETTER_AUTH_URL).origin }],
    tags: [...new Set(["Authentication", ...contracts.map((c) => c.tag)])].map((name) => ({
      name,
    })),
    components: {
      ...library.components,
      securitySchemes: {
        sessionCookie: { type: "apiKey", in: "cookie", name: "better-auth.session_token" },
      },
    },
    paths,
  };
}

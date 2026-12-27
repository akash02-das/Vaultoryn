import type { z } from "zod";
import { auth } from "@/lib/auth";
import { env } from "@/lib/env";
import { databaseCode, DomainError } from "@/lib/errors";
import type { Contract } from "./contract";
import { ApiError } from "./errors";

const MAX_BODY_BYTES = 64 * 1024;

type Session = NonNullable<Awaited<ReturnType<typeof auth.api.getSession>>>;
type Input<S> = S extends z.ZodType ? z.output<S> : undefined;
type RouteContext = { params: Promise<Record<string, string | string[] | undefined>> };

const STATUS = { not_found: 404, conflict: 409, invalid: 422 } as const;

function reply(status: number, body: unknown) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

/** Cookie sessions are sent automatically by browsers, so changes must come from our own origin. */
function assertSameOrigin(request: Request) {
  if (request.headers.get("origin") !== new URL(env.BETTER_AUTH_URL).origin) {
    throw new ApiError(403, "BAD_ORIGIN", "Request origin is not allowed");
  }
}

async function readBody(request: Request, schema: z.ZodType) {
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    throw new ApiError(415, "UNSUPPORTED_MEDIA_TYPE", "Send the request body as application/json");
  }
  const text = await request.text();
  if (Buffer.byteLength(text) > MAX_BODY_BYTES) {
    throw new ApiError(413, "PAYLOAD_TOO_LARGE", "Request body is too large");
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new ApiError(400, "INVALID_JSON", "Request body is not valid JSON");
  }
  return validate(schema, json, "body");
}

function validate(schema: z.ZodType, value: unknown, source: string) {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    const fields = Object.fromEntries(
      parsed.error.issues.map((issue) => [issue.path.join(".") || source, issue.message]),
    );
    throw new ApiError(422, "VALIDATION_FAILED", "Check the highlighted fields", fields);
  }
  return parsed.data;
}

export function handle<
  Body extends z.ZodType | undefined,
  Params extends z.ZodType | undefined,
  Query extends z.ZodType | undefined,
>(
  contract: Contract<Body, Params, Query>,
  work: (input: {
    user: Session["user"];
    body: Input<Body>;
    params: Input<Params>;
    query: Input<Query>;
  }) => Promise<unknown>,
) {
  return async (request: Request, context?: RouteContext): Promise<Response> => {
    try {
      if (contract.method !== "get") assertSameOrigin(request);
      const session = await auth.api.getSession({ headers: request.headers });
      if (!session) throw new ApiError(401, "UNAUTHENTICATED", "Sign in to continue");
      let params: unknown;
      if (contract.params) {
        const parsed = contract.params.safeParse(await context?.params);
        if (!parsed.success) throw new ApiError(404, "NOT_FOUND", "Not found");
        params = parsed.data;
      }
      const query = contract.query
        ? validate(contract.query, Object.fromEntries(new URL(request.url).searchParams), "query")
        : undefined;
      const body = contract.body ? await readBody(request, contract.body) : undefined;
      const result = await work({
        user: session.user,
        body: body as Input<Body>,
        params: params as Input<Params>,
        query: query as Input<Query>,
      });
      if (!contract.response) return new Response(null, { status: 204 });
      // Parsing strips anything the documentation does not promise.
      return reply(contract.status ?? 200, contract.response.parse(result));
    } catch (error) {
      if (error instanceof ApiError) {
        const { code, message, fields } = error;
        return reply(error.status, { error: { code, message, fields } });
      }
      if (error instanceof DomainError) {
        const { code, message, fields } = error;
        return reply(STATUS[error.kind], { error: { code, message, fields } });
      }
      // Only the type and database code: messages can contain query values (amounts, names).
      console.error(
        `[api] ${contract.method.toUpperCase()} ${contract.path} failed`,
        (error as Error)?.name,
        databaseCode(error) ?? "",
      );
      return reply(500, { error: { code: "INTERNAL", message: "Something went wrong" } });
    }
  };
}

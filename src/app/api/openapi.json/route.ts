import { buildOpenApiDocument } from "@/lib/api/openapi";
import { apiDocsEnabled } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!apiDocsEnabled) return new Response("Not Found", { status: 404 });
  return Response.json(await buildOpenApiDocument());
}

import { apiDocsEnabled } from "@/lib/env";

export const dynamic = "force-dynamic";

// validatorUrl null: otherwise Swagger UI sends the document to an external validator.
const script = `SwaggerUIBundle({
  url: "/api/openapi.json",
  dom_id: "#swagger-ui",
  validatorUrl: null,
  tryItOutEnabled: true,
});`;

export function GET() {
  if (!apiDocsEnabled) return new Response("Not Found", { status: 404 });
  return new Response(script, { headers: { "Content-Type": "text/javascript; charset=utf-8" } });
}

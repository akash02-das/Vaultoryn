import { apiDocsEnabled } from "@/lib/env";

export const dynamic = "force-dynamic";

const page = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Vaultoryn API</title>
  <link rel="icon" href="/icon.svg">
  <link rel="stylesheet" href="/swagger-ui/swagger-ui.css">
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="/swagger-ui/swagger-ui-bundle.js"></script>
  <script src="/api/docs/init.js"></script>
</body>
</html>`;

export function GET() {
  if (!apiDocsEnabled) return new Response("Not Found", { status: 404 });
  return new Response(page, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}

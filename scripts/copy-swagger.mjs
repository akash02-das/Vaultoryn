// Serves Swagger UI from our own origin instead of a CDN.
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const source = path.dirname(createRequire(import.meta.url).resolve("swagger-ui-dist/package.json"));
mkdirSync("public/swagger-ui", { recursive: true });
for (const file of ["swagger-ui.css", "swagger-ui-bundle.js"]) {
  copyFileSync(path.join(source, file), path.join("public/swagger-ui", file));
}

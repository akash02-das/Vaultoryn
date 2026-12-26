import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

if (existsSync(".env")) process.loadEnvFile(".env");

// Integration tests always use their own database, recreated on each run.
function testDatabase(value: string | undefined) {
  if (!value) return "";
  const url = new URL(value);
  url.pathname = "/vaultoryn_test";
  return url.toString();
}

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["tests/{unit,integration}/**/*.test.ts"],
    globalSetup: "./tests/integration/global-setup.ts",
    env: {
      RATES_FETCH: "false",
      DATABASE_URL: testDatabase(process.env.DATABASE_URL),
      DATABASE_MIGRATION_URL: testDatabase(process.env.DATABASE_MIGRATION_URL),
    },
    testTimeout: 20_000,
    hookTimeout: 60_000,
  },
});

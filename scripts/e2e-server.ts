// Production build of the app against a fresh database, with email written to disk.
import { spawn } from "node:child_process";
import { rmSync } from "node:fs";
import { ensurePostgres, loadEnv, setupDatabase, urlsFromEnv } from "./lib/database";

async function main() {
  loadEnv();
  const urls = urlsFromEnv("vaultoryn_e2e");
  if (!urls.adminUrl) throw new Error("End-to-end tests need DATABASE_ADMIN_URL");
  const stop = await ensurePostgres(urls.adminUrl);
  await setupDatabase(urls, { reset: true });
  rmSync(".data/e2e-mail", { recursive: true, force: true });

  const app = spawn("node_modules/.bin/next", ["start", "--port", "3100"], {
    stdio: "inherit",
    env: {
      ...process.env,
      DATABASE_URL: urls.appUrl,
      BETTER_AUTH_URL: "http://localhost:3100",
      MAIL_OUTBOX: ".data/e2e-mail",
      ALLOWED_SIGNUP_EMAILS: "",
      PASSWORD_BREACH_CHECK: "false",
      API_DOCS: "true",
      RATES_FETCH: "false",
    },
  });

  const shutdown = async (code = 0) => {
    app.kill("SIGTERM");
    await stop();
    process.exit(code);
  };
  for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => void shutdown());
  app.once("exit", (code) => void shutdown(code ?? 1));
}

void main();

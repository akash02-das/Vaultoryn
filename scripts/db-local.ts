import { loadEnv, setupDatabase, startEmbeddedPostgres, urlsFromEnv } from "./lib/database";

async function main() {
  loadEnv();
  const urls = urlsFromEnv();
  if (!urls.adminUrl) throw new Error("DATABASE_ADMIN_URL is not set");
  const server = await startEmbeddedPostgres(urls.adminUrl);
  await setupDatabase(urls);
  console.log(`PostgreSQL is ready on port ${new URL(urls.adminUrl).port}. Press Ctrl+C to stop.`);

  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(signal, () => void server.stop().then(() => process.exit(0)));
  }
  setInterval(() => {}, 60_000);
}

void main();

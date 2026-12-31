import {
  isReachable,
  loadEnv,
  setupDatabase,
  startEmbeddedPostgres,
  urlsFromEnv,
} from "./lib/database";

async function main() {
  loadEnv();
  const urls = urlsFromEnv();
  if (!urls.adminUrl) throw new Error("DATABASE_ADMIN_URL is not set");
  const { port } = new URL(urls.adminUrl);

  // Starting a second server on the same data fails without saying why.
  if (await isReachable(urls.adminUrl)) {
    await setupDatabase(urls);
    console.log(`PostgreSQL is already running on port ${port} and is up to date.`);
    return;
  }

  const server = await startEmbeddedPostgres(urls.adminUrl);
  await setupDatabase(urls);
  console.log(`PostgreSQL is ready on port ${port}. Press Ctrl+C to stop.`);

  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(signal, () => void server.stop().then(() => process.exit(0)));
  }
  setInterval(() => {}, 60_000);
}

main().catch((error: unknown) => {
  console.error(error ?? "PostgreSQL did not start. Is its port already in use?");
  process.exit(1);
});

import { ensurePostgres, loadEnv, setupDatabase, urlsFromEnv } from "../../scripts/lib/database";

export default async function setup() {
  loadEnv();
  const urls = urlsFromEnv("vaultoryn_test");
  if (!urls.adminUrl) throw new Error("Tests need DATABASE_ADMIN_URL to recreate their database");
  const stop = await ensurePostgres(urls.adminUrl);
  await setupDatabase(urls, { reset: true });
  return stop;
}

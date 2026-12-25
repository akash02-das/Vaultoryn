import { loadEnv, setupDatabase, urlsFromEnv } from "./lib/database";

async function main() {
  loadEnv();
  await setupDatabase(urlsFromEnv());
  console.log("Database is up to date.");
}

void main();

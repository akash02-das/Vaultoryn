async function main() {
  // Not through ./lib/database, which brings the exit hooks of embedded PostgreSQL with it.
  const { existsSync } = await import("node:fs");
  if (existsSync(".env")) process.loadEnvFile(".env");
  // Imported after the environment is loaded, which the app's modules read as they start.
  const { runAllRecurring } = await import("../src/modules/recurring/job");
  const { pool } = await import("../src/lib/db");
  const result = await runAllRecurring();
  console.log(`Recurring: ${result.posted} recorded across ${result.vaults} vaults.`);
  if (result.failedVaults > 0) process.exitCode = 1;
  await pool.end();
}

void main();

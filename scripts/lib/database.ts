import { existsSync } from "node:fs";
import path from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";

export type DatabaseUrls = { adminUrl?: string; migrationUrl: string; appUrl: string };

/** Project-local PostgreSQL that needs no root access or Docker. */
export async function startEmbeddedPostgres(adminUrl: string, dataDir = ".data/postgres") {
  const url = new URL(adminUrl);
  const server = new EmbeddedPostgres({
    databaseDir: path.resolve(dataDir),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    port: Number(url.port),
    persistent: true,
    initdbFlags: ["--encoding=UTF8", "--locale=C"],
    onLog: () => {},
  });
  if (!existsSync(path.join(dataDir, "PG_VERSION"))) await server.initialise();
  await server.start();
  return server;
}

export async function isReachable(connectionString: string) {
  const client = new pg.Client({ connectionString, connectionTimeoutMillis: 2000 });
  try {
    await client.connect();
    return true;
  } catch {
    return false;
  } finally {
    await client.end().catch(() => {});
  }
}

/** Uses a running server if there is one, otherwise starts one and returns how to stop it. */
export async function ensurePostgres(adminUrl: string): Promise<() => Promise<void>> {
  if (await isReachable(adminUrl)) return async () => {};
  const server = await startEmbeddedPostgres(adminUrl);
  return () => server.stop();
}

async function run(connectionString: string, work: (client: pg.Client) => Promise<void>) {
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    await work(client);
  } finally {
    await client.end();
  }
}

/** Creates the two roles and the database (when an admin URL is given), then migrates. */
export async function setupDatabase(urls: DatabaseUrls, options: { reset?: boolean } = {}) {
  const migration = new URL(urls.migrationUrl);
  const app = new URL(urls.appUrl);
  const database = pg.escapeIdentifier(migration.pathname.slice(1));
  const owner = decodeURIComponent(migration.username);

  if (urls.adminUrl) {
    await run(urls.adminUrl, async (client) => {
      for (const url of [migration, app]) {
        const name = decodeURIComponent(url.username);
        const { rowCount } = await client.query("select 1 from pg_roles where rolname = $1", [
          name,
        ]);
        const verb = rowCount ? "alter" : "create";
        const password = pg.escapeLiteral(decodeURIComponent(url.password));
        await client.query(
          `${verb} role ${pg.escapeIdentifier(name)} login nosuperuser nobypassrls password ${password}`,
        );
      }
      if (options.reset) await client.query(`drop database if exists ${database} with (force)`);
      const { rowCount } = await client.query("select 1 from pg_database where datname = $1", [
        migration.pathname.slice(1),
      ]);
      if (!rowCount) {
        await client.query(`create database ${database} owner ${pg.escapeIdentifier(owner)}`);
      }
    });
  }

  await run(urls.migrationUrl, async (client) => {
    await migrate(drizzle(client), { migrationsFolder: "drizzle" });
  });
}

export function urlsFromEnv(databaseName?: string): DatabaseUrls {
  const read = (name: string) => {
    const value = process.env[name];
    if (!value) throw new Error(`${name} is not set`);
    if (!databaseName) return value;
    const url = new URL(value);
    url.pathname = `/${databaseName}`;
    return url.toString();
  };
  return {
    adminUrl: process.env.DATABASE_ADMIN_URL,
    migrationUrl: read("DATABASE_MIGRATION_URL"),
    appUrl: read("DATABASE_URL"),
  };
}

export function loadEnv() {
  if (existsSync(".env")) process.loadEnvFile(".env");
}

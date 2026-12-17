/**
 * Test-database helpers for integration tests in any package (api, worker). Not part of the
 * main entry: import from "@ordershield/db/testing".
 */
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { Client } from "pg";

/** URL of the integration-test database: TEST_DATABASE_URL, or DATABASE_URL with `_test` appended to its name. */
export function testDatabaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  if (env.TEST_DATABASE_URL) return env.TEST_DATABASE_URL;
  const url = new URL(
    env.DATABASE_URL ?? "postgresql://ordershield:ordershield@localhost:5432/ordershield",
  );
  url.pathname = `${url.pathname}_test`;
  return url.toString();
}

/**
 * Creates the test database if needed and applies all migrations to it. Safe to run from
 * several test processes at once: CREATE DATABASE races are tolerated and Prisma Migrate takes
 * an advisory lock.
 */
export async function prepareTestDatabase(testUrl = testDatabaseUrl()): Promise<void> {
  const url = new URL(testUrl);
  const dbName = url.pathname.slice(1);
  const admin = new URL(testUrl);
  admin.pathname = "/postgres";

  const client = new Client({ connectionString: admin.toString(), connectionTimeoutMillis: 3000 });
  try {
    await client.connect();
  } catch (error) {
    throw new Error(
      `Integration tests need Postgres at ${url.host}. Start it with \`pnpm infra:up\`. (${String(error)})`,
    );
  }
  try {
    const exists = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [dbName]);
    if (exists.rowCount === 0) {
      await client
        .query(`CREATE DATABASE "${dbName.replace(/"/g, "")}"`)
        .catch((error: { code?: string }) => {
          if (error.code !== "42P04") throw error; // 42P04: created concurrently by another run
        });
    }
  } finally {
    await client.end();
  }

  const dbPackageDir = join(__dirname, "..");
  const require = createRequire(join(dbPackageDir, "package.json"));
  const prismaCli = join(dirname(require.resolve("prisma/package.json")), "build", "index.js");
  execFileSync(process.execPath, [prismaCli, "migrate", "deploy"], {
    cwd: dbPackageDir,
    env: { ...process.env, DATABASE_URL: testUrl },
    stdio: "pipe",
  });
}

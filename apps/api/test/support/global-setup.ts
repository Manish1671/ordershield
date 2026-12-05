import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { Client } from "pg";
import { testDatabaseUrl } from "./test-db";

/** Creates the test database if needed and applies all migrations to it. */
export default async function setup(): Promise<void> {
  const testUrl = testDatabaseUrl();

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
    if (exists.rowCount === 0) await client.query(`CREATE DATABASE "${dbName.replace(/"/g, "")}"`);
  } finally {
    await client.end();
  }

  const require = createRequire(__filename);
  const prismaCli = join(dirname(require.resolve("prisma/package.json")), "build", "index.js");
  execFileSync(process.execPath, [prismaCli, "migrate", "deploy"], {
    cwd: join(__dirname, "..", ".."),
    env: { ...process.env, DATABASE_URL: testUrl },
    stdio: "pipe",
  });
}

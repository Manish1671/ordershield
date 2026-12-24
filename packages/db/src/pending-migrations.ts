/**
 * Exits with 0 when every migration is applied and 1 when some are not. The Prisma CLI takes long on a
 * tiny server, so the free-tier container starts it only when this says so.
 */
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { Client } from "pg";

async function main(): Promise<boolean> {
  const db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    const { rows } = await db.query<{ migration_name: string }>(
      "SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL",
    );
    const applied = new Set(rows.map((row) => row.migration_name));
    return readdirSync(join(__dirname, "../prisma/migrations"), { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .every((entry) => applied.has(entry.name));
  } finally {
    await db.end();
  }
}

main().then(
  (done) => process.exit(done ? 0 : 1),
  () => process.exit(1), // no migrations table yet
);

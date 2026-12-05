import { existsSync } from "node:fs";
import { join } from "node:path";
import { defineConfig } from "prisma/config";

// Prisma 7 no longer reads .env itself. Load the repo-root .env (if present) for the CLI and the
// seed script; variables already set in the environment (compose, CI) take precedence.
const rootEnv = join(__dirname, "..", "..", ".env");
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

// The fallback matches .env.example so `prisma generate` works with no database or env file.
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url:
      process.env.DATABASE_URL ?? "postgresql://ordershield:ordershield@localhost:5432/ordershield",
  },
});

/**
 * Seeds the synthetic demo brand (see src/demo/seed-demo.ts).
 *
 * Credentials come from SEED_OWNER_EMAIL / SEED_OWNER_PASSWORD (dev values in .env.example).
 * Run: pnpm db:seed
 */
import { createPrismaClient } from "@ordershield/db";
import { seedDemo } from "../src/demo/seed-demo";

async function main(): Promise<void> {
  const prisma = createPrismaClient(
    process.env.DATABASE_URL ?? "postgresql://ordershield:ordershield@localhost:5432/ordershield",
  );
  try {
    await seedDemo(prisma);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});

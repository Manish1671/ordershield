/**
 * Seed: one demo brand with an OWNER user, and a view-only user for the public demo when
 * DEMO_VIEWER_EMAIL is set. Idempotent (safe to re-run).
 * The brand is labelled synthetic; it holds no real merchant data.
 *
 * Credentials come from SEED_OWNER_EMAIL / SEED_OWNER_PASSWORD (dev values in .env.example).
 * Run: pnpm db:seed
 */
import { randomBytes } from "node:crypto";
import { hashPassword } from "../src/auth/password";
import { createPrismaClient } from "@ordershield/db";
import { defaultRuleRows } from "../src/rules/default-rules";

const DEMO_SLUG = "demo-brand";
/** The password in .env.example: public, so never usable on a real server. */
const EXAMPLE_PASSWORD = "demo-password-change-me";

async function main(): Promise<void> {
  const email = process.env.SEED_OWNER_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_OWNER_PASSWORD;
  if (!email || !password) {
    throw new Error(
      "Set SEED_OWNER_EMAIL and SEED_OWNER_PASSWORD (copy .env.example to .env for dev values)",
    );
  }
  if (process.env.NODE_ENV === "production" && password === EXAMPLE_PASSWORD) {
    throw new Error("Refusing to use the example password with NODE_ENV=production");
  }
  if (password.length < 12) throw new Error("SEED_OWNER_PASSWORD must be at least 12 characters");

  const prisma = createPrismaClient(
    process.env.DATABASE_URL ?? "postgresql://ordershield:ordershield@localhost:5432/ordershield",
  );
  try {
    const brand = await prisma.brand.upsert({
      where: { slug: DEMO_SLUG },
      create: { name: "Demo Brand (synthetic)", slug: DEMO_SLUG },
      update: {},
    });
    if ((await prisma.rule.count({ where: { brandId: brand.id } })) === 0) {
      await prisma.rule.createMany({ data: defaultRuleRows(brand.id) });
    }
    // Assumed RTO cost for the synthetic demo brand only, so the savings estimate has a value.
    // Real brands set their own in Settings; there is no default.
    await prisma.brand.update({
      where: { id: brand.id },
      data: { settings: { rtoCostRupees: 150 } },
    });
    const passwordHash = await hashPassword(password);
    const user = await prisma.user.upsert({
      where: { email },
      create: { brandId: brand.id, email, name: "Demo Owner", passwordHash, role: "OWNER" },
      update: { brandId: brand.id, passwordHash, role: "OWNER" },
    });
    console.log(`Seeded brand "${brand.name}" (${brand.slug}) with OWNER ${user.email}`);

    const viewerEmail = process.env.DEMO_VIEWER_EMAIL?.trim().toLowerCase();
    if (viewerEmail) {
      const existing = await prisma.user.findUnique({ where: { email: viewerEmail } });
      if (existing && (existing.brandId !== brand.id || existing.role !== "VIEWER")) {
        throw new Error("DEMO_VIEWER_EMAIL already belongs to another account");
      }
      if (!existing) {
        // Nobody knows this password: the account is entered through POST /auth/demo only.
        const unusable = await hashPassword(randomBytes(32).toString("base64"));
        await prisma.user.create({
          data: {
            brandId: brand.id,
            email: viewerEmail,
            name: "Demo visitor",
            passwordHash: unusable,
            role: "VIEWER",
          },
        });
      }
      console.log(`View-only demo user ready: ${viewerEmail}`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});

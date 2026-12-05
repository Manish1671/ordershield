import { randomBytes } from "node:crypto";

/** "Acme Apparel & Co." -> "acme-apparel-co". Falls back to "brand" for names with no ASCII letters. */
export function slugify(name: string): string {
  const slug = name
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
  return slug || "brand";
}

export function withRandomSuffix(slug: string): string {
  return `${slug}-${randomBytes(3).toString("hex")}`;
}

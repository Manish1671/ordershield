import type { PrismaClient } from "@ordershield/db";

/** Points the customer links in a brand's stored messages at the web app's current address. */
export function repointLinks(
  prisma: PrismaClient,
  brandId: string,
  webUrl: string,
): Promise<number> {
  const base = `${new URL(webUrl).origin}/v/`;
  return prisma.$executeRaw`
    UPDATE messages SET body = regexp_replace(body, 'https?://[^/[:space:]]+/v/', ${base}, 'g')
    WHERE "brandId" = ${brandId}::uuid AND body ~ 'https?://[^/[:space:]]+/v/'
      AND position(${base} in body) = 0`;
}

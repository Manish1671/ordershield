import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import type { ApiKeySummary, CreatedApiKey } from "@ordershield/shared";
import type { PrismaClient } from "../generated/prisma/client";
import type { ApiKeyPrincipal } from "../auth/principal";
import { SYSTEM_PRISMA, TENANT_PRISMA, type TenantPrisma } from "../prisma/prisma";
import { requireTenantId } from "../tenancy/tenant-context";
import { generateApiKey, hashApiKey, isWellFormedApiKey } from "./api-key-format";

/** Only write lastUsedAt when it is older than this, so busy keys do not write on every request. */
const LAST_USED_RESOLUTION_MS = 60_000;

const summarySelect = {
  id: true,
  name: true,
  prefix: true,
  createdAt: true,
  lastUsedAt: true,
  revokedAt: true,
} as const;

@Injectable()
export class ApiKeysService {
  constructor(
    @Inject(TENANT_PRISMA) private readonly db: TenantPrisma,
    @Inject(SYSTEM_PRISMA) private readonly system: PrismaClient,
  ) {}

  /** Creates a key for the current brand. The plaintext key is in the result and nowhere else. */
  async create(name: string, createdById: string): Promise<CreatedApiKey> {
    const { key, prefix, keyHash } = generateApiKey();
    const row = await this.db.apiKey.create({
      // brandId is required by the generated types; the tenant extension rejects any value other
      // than the current tenant, so passing it is a type formality, not a trust decision.
      data: { brandId: requireTenantId(), name, prefix, keyHash, createdById },
      select: summarySelect,
    });
    return { ...toSummary(row), key };
  }

  async list(): Promise<ApiKeySummary[]> {
    const rows = await this.db.apiKey.findMany({
      select: summarySelect,
      orderBy: { createdAt: "desc" },
    });
    return rows.map(toSummary);
  }

  /** Revokes a key of the current brand. Another brand's key id is indistinguishable from a missing one. */
  async revoke(id: string): Promise<ApiKeySummary> {
    const existing = await this.db.apiKey.findUnique({ where: { id }, select: summarySelect });
    if (!existing) throw new NotFoundException("API key not found");
    if (existing.revokedAt) return toSummary(existing);
    const row = await this.db.apiKey.update({
      where: { id },
      data: { revokedAt: new Date() },
      select: summarySelect,
    });
    return toSummary(row);
  }

  /**
   * Resolves a presented key to its brand. Runs before any tenant is known, so it uses the
   * system client, looking up by the key's hash (a unique index).
   */
  async authenticate(key: string): Promise<ApiKeyPrincipal | null> {
    if (!isWellFormedApiKey(key)) return null;
    const row = await this.system.apiKey.findUnique({
      where: { keyHash: hashApiKey(key) },
      select: { id: true, brandId: true, revokedAt: true, lastUsedAt: true },
    });
    if (!row || row.revokedAt) return null;

    const now = Date.now();
    if (!row.lastUsedAt || now - row.lastUsedAt.getTime() > LAST_USED_RESOLUTION_MS) {
      await this.system.apiKey.update({
        where: { id: row.id },
        data: { lastUsedAt: new Date(now) },
      });
    }
    return { kind: "apiKey", apiKeyId: row.id, brandId: row.brandId };
  }
}

function toSummary(row: {
  id: string;
  name: string;
  prefix: string;
  createdAt: Date;
  lastUsedAt: Date | null;
  revokedAt: Date | null;
}): ApiKeySummary {
  return {
    id: row.id,
    name: row.name,
    prefix: row.prefix,
    createdAt: row.createdAt.toISOString(),
    lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
    revokedAt: row.revokedAt?.toISOString() ?? null,
  };
}

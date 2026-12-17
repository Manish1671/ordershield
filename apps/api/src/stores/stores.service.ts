import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import { requireTenantId } from "@ordershield/db";
import type {
  CreateStoreRequest,
  StoreSummary,
  StoreWithSecret,
  UpdateStoreRequest,
} from "@ordershield/shared";
import { randomToken } from "../common/crypto";
import { SECRET_BOX, type SecretBox } from "../common/secret-box";
import { TENANT_PRISMA, type TenantPrisma } from "../prisma/prisma";

const summarySelect = {
  id: true,
  name: true,
  platform: true,
  externalRef: true,
  isActive: true,
  createdAt: true,
} as const;

type StoreRow = {
  id: string;
  name: string;
  platform: StoreSummary["platform"];
  externalRef: string | null;
  isActive: boolean;
  createdAt: Date;
};

export function newWebhookSecret(): string {
  return `whsec_${randomToken(32)}`;
}

@Injectable()
export class StoresService {
  constructor(
    @Inject(TENANT_PRISMA) private readonly db: TenantPrisma,
    @Inject(SECRET_BOX) private readonly box: SecretBox,
  ) {}

  async list(): Promise<StoreSummary[]> {
    const rows = await this.db.store.findMany({
      select: summarySelect,
      orderBy: { createdAt: "asc" },
    });
    return rows.map(toSummary);
  }

  async get(id: string): Promise<StoreSummary> {
    const row = await this.db.store.findUnique({ where: { id }, select: summarySelect });
    if (!row) throw new NotFoundException("Store not found");
    return toSummary(row);
  }

  /** Creates a store with a fresh webhook secret, returned here once and stored encrypted. */
  async create(input: CreateStoreRequest): Promise<StoreWithSecret> {
    const webhookSecret = newWebhookSecret();
    const row = await this.db.store.create({
      data: {
        brandId: requireTenantId(),
        name: input.name,
        platform: input.platform,
        externalRef: input.externalRef ?? null,
        webhookSecretEnc: this.box.encrypt(webhookSecret),
      },
      select: summarySelect,
    });
    return { ...toSummary(row), webhookSecret };
  }

  async update(id: string, input: UpdateStoreRequest): Promise<StoreSummary> {
    await this.get(id);
    const row = await this.db.store.update({ where: { id }, data: input, select: summarySelect });
    return toSummary(row);
  }

  /** Replaces the webhook secret; the old one stops working immediately. */
  async rotateSecret(id: string): Promise<StoreWithSecret> {
    await this.get(id);
    const webhookSecret = newWebhookSecret();
    const row = await this.db.store.update({
      where: { id },
      data: { webhookSecretEnc: this.box.encrypt(webhookSecret) },
      select: summarySelect,
    });
    return { ...toSummary(row), webhookSecret };
  }
}

function toSummary(row: StoreRow): StoreSummary {
  return { ...row, createdAt: row.createdAt.toISOString() };
}

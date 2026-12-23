import {
  BadRequestException,
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { runInTenant } from "@ordershield/db";
import { SIGNATURE_HEADER, STORE_HEADER, verifyWebhookSignature } from "@ordershield/shared/node";
import { SECRET_BOX, type SecretBox } from "../common/secret-box";
import { TENANT_PRISMA, type TenantPrisma } from "../prisma/prisma";
import type { AuthenticatedRequest } from "../auth/principal";
import { webhookRejections } from "../observability/metrics";

export interface SignedWebhookRequest extends AuthenticatedRequest {
  rawBody?: Buffer;
  /** The store that signed this request, set once the signature checks out. */
  storeId?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Second factor for store webhooks, after the API key: the body must carry a fresh HMAC
 * signature made with the named store's webhook secret. The store is looked up within the API
 * key's brand, so a key from brand A can never post as brand B's store.
 */
@Injectable()
export class WebhookSignatureGuard implements CanActivate {
  constructor(
    @Inject(TENANT_PRISMA) private readonly db: TenantPrisma,
    @Inject(SECRET_BOX) private readonly box: SecretBox,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<SignedWebhookRequest>();
    const principal = req.principal;
    if (!principal) throw new UnauthorizedException();

    const storeId = req.headers[STORE_HEADER];
    if (typeof storeId !== "string" || !UUID.test(storeId)) {
      throw new BadRequestException(`Missing or invalid ${STORE_HEADER} header`);
    }
    const store = await runInTenant(principal.brandId, () =>
      this.db.store.findUnique({
        where: { id: storeId },
        select: { webhookSecretEnc: true, isActive: true },
      }),
    );
    if (!store) {
      webhookRejections.inc({ reason: "unknown_store" });
      throw new UnauthorizedException("Unknown store");
    }
    if (!store.isActive) throw new ForbiddenException("Store is disabled");
    if (!req.rawBody) throw new BadRequestException("Empty body");

    const signature = req.headers[SIGNATURE_HEADER];
    const result = verifyWebhookSignature(
      this.box.decrypt(store.webhookSecretEnc),
      req.rawBody,
      typeof signature === "string" ? signature : undefined,
    );
    if (result !== "ok") {
      webhookRejections.inc({ reason: `signature_${result}` });
      throw new UnauthorizedException(`Webhook signature ${result}`);
    }
    req.storeId = storeId;
    return true;
  }
}

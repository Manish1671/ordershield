import type { UserRole } from "@ordershield/shared";
import type { Request } from "express";

/** A signed-in dashboard user (from the access-token cookie). */
export interface UserPrincipal {
  readonly kind: "user";
  readonly userId: string;
  readonly brandId: string;
  readonly role: UserRole;
}

/** A machine caller authenticated with an API key. */
export interface ApiKeyPrincipal {
  readonly kind: "apiKey";
  readonly apiKeyId: string;
  readonly brandId: string;
}

export type Principal = UserPrincipal | ApiKeyPrincipal;

export interface AuthenticatedRequest extends Request {
  principal?: Principal;
}

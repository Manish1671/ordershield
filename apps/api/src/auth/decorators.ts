import { createParamDecorator, type ExecutionContext, SetMetadata } from "@nestjs/common";
import type { UserRole } from "@ordershield/shared";
import type { AuthenticatedRequest, Principal } from "./principal";

export type AuthMode = "user" | "apiKey" | "public";
export const AUTH_MODE = "ordershield:auth-mode";
export const ROLES = "ordershield:roles";

/**
 * Every route requires a signed-in dashboard user unless marked otherwise, so a forgotten
 * decorator fails closed.
 */
export const Public = () => SetMetadata(AUTH_MODE, "public" satisfies AuthMode);

/** Machine endpoint: authenticate with an API key (`Authorization: Bearer osk_…` or `X-API-Key`). */
export const ApiKeyAuth = () => SetMetadata(AUTH_MODE, "apiKey" satisfies AuthMode);

/** Restrict a user route to the given roles. */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES, roles);

/** Injects the authenticated principal. */
export const CurrentPrincipal = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): Principal | undefined =>
    ctx.switchToHttp().getRequest<AuthenticatedRequest>().principal,
);

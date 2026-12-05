import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { UserRole } from "@ordershield/shared";
import { ROLES } from "./decorators";
import type { AuthenticatedRequest } from "./principal";

/** Global guard (runs after AuthGuard): enforces @Roles(...) on user routes. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(@Inject(Reflector) private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<UserRole[] | undefined>(ROLES, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!roles || roles.length === 0) return true;

    const principal = context.switchToHttp().getRequest<AuthenticatedRequest>().principal;
    // API keys carry no role, so role-restricted routes are never reachable with a key.
    if (principal?.kind !== "user" || !roles.includes(principal.role)) {
      throw new ForbiddenException("Your role does not allow this action");
    }
    return true;
  }
}

import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from "@nestjs/common";
import { Observable } from "rxjs";
import type { AuthenticatedRequest } from "../auth/principal";
import { runInTenant } from "./tenant-context";

/**
 * Runs each authenticated request's handler inside the tenant context of its principal
 * (user session or API key), so TENANT_PRISMA scopes every query to that brand.
 * Registered globally; guards have already authenticated the request when this runs.
 */
@Injectable()
export class TenantContextInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const principal = context.switchToHttp().getRequest<AuthenticatedRequest>().principal;
    if (!principal) return next.handle();
    return new Observable((subscriber) =>
      runInTenant(principal.brandId, () => next.handle().subscribe(subscriber)),
    );
  }
}

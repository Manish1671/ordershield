import {
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { ApiKeysService } from "../api-keys/api-keys.service";
import { ACCESS_COOKIE } from "./cookies";
import { AUTH_MODE, type AuthMode } from "./decorators";
import type { AuthenticatedRequest } from "./principal";
import { TokensService } from "./tokens.service";

/** Global guard: authenticates every request according to its route's AuthMode. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(TokensService) private readonly tokens: TokensService,
    @Inject(ApiKeysService) private readonly apiKeys: ApiKeysService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const mode =
      this.reflector.getAllAndOverride<AuthMode | undefined>(AUTH_MODE, [
        context.getHandler(),
        context.getClass(),
      ]) ?? "user";
    if (mode === "public") return true;

    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();

    if (mode === "apiKey") {
      const key = extractApiKey(req);
      const principal = key ? await this.apiKeys.authenticate(key) : null;
      if (!principal) throw new UnauthorizedException("Valid API key required");
      req.principal = principal;
      return true;
    }

    const token = (req.cookies as Record<string, string> | undefined)?.[ACCESS_COOKIE];
    const principal = token ? await this.tokens.verifyAccessToken(token) : null;
    if (!principal) throw new UnauthorizedException("Sign in required");
    req.principal = principal;
    return true;
  }
}

function extractApiKey(req: AuthenticatedRequest): string | undefined {
  const header = req.headers["x-api-key"];
  if (typeof header === "string" && header) return header.trim();
  const auth = req.headers.authorization;
  if (auth?.startsWith("Bearer ")) return auth.slice("Bearer ".length).trim();
  return undefined;
}

import { Inject, Injectable } from "@nestjs/common";
import { USER_ROLES, type UserRole } from "@ordershield/shared";
import { jwtVerify, SignJWT } from "jose";
import { APP_CONFIG, type AppConfig } from "../config";
import type { UserPrincipal } from "./principal";

const ISSUER = "ordershield-api";
const AUDIENCE = "ordershield-dashboard";

/** Issues and verifies short-lived access-token JWTs (HS256). */
@Injectable()
export class TokensService {
  private readonly key: Uint8Array;

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {
    this.key = new TextEncoder().encode(config.JWT_ACCESS_SECRET);
  }

  signAccessToken(user: { userId: string; brandId: string; role: UserRole }): Promise<string> {
    return new SignJWT({ brandId: user.brandId, role: user.role })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(user.userId)
      .setIssuer(ISSUER)
      .setAudience(AUDIENCE)
      .setIssuedAt()
      .setExpirationTime(`${this.config.ACCESS_TOKEN_TTL_SECONDS}s`)
      .sign(this.key);
  }

  /** Returns the principal for a valid token, or null for any invalid/expired/tampered token. */
  async verifyAccessToken(token: string): Promise<UserPrincipal | null> {
    try {
      const { payload } = await jwtVerify(token, this.key, {
        issuer: ISSUER,
        audience: AUDIENCE,
        algorithms: ["HS256"],
      });
      const { sub, brandId, role } = payload;
      if (
        typeof sub !== "string" ||
        typeof brandId !== "string" ||
        !USER_ROLES.includes(role as UserRole)
      ) {
        return null;
      }
      return { kind: "user", userId: sub, brandId, role: role as UserRole };
    } catch {
      return null;
    }
  }
}

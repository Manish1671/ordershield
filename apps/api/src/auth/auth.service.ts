import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import type {
  AuthSessionResponse,
  LoginRequest,
  SignupRequest,
  UserRole,
} from "@ordershield/shared";
import { randomUUID } from "node:crypto";
import { randomToken, sha256 } from "../common/crypto";
import { APP_CONFIG, type AppConfig } from "../config";
import type { PrismaClient } from "@ordershield/db";
import { uniqueViolationTarget } from "../common/prisma-errors";
import { defaultRuleRows } from "../rules/default-rules";
import { SYSTEM_PRISMA } from "../prisma/prisma";
import type { IssuedTokens } from "./cookies";
import { dummyPasswordHash, hashPassword, verifyPassword } from "./password";
import { slugify, withRandomSuffix } from "./slug";
import { TokensService } from "./tokens.service";

export interface ClientMeta {
  userAgent?: string;
  ip?: string;
}

export interface AuthResult {
  session: AuthSessionResponse;
  tokens: IssuedTokens;
}

interface SessionUser {
  id: string;
  brandId: string;
  role: UserRole;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Signup, login, refresh-token rotation and logout. Uses the SYSTEM client because each of these
 * runs before the caller's brand is known; every lookup is by a globally unique key
 * (email, refresh-token hash), never a broad scan.
 */
@Injectable()
export class AuthService {
  constructor(
    @Inject(SYSTEM_PRISMA) private readonly prisma: PrismaClient,
    @Inject(TokensService) private readonly tokens: TokensService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /** Creates a Brand and its OWNER user, then signs them in. */
  async signup(input: SignupRequest, meta: ClientMeta): Promise<AuthResult> {
    const passwordHash = await hashPassword(input.password);
    const baseSlug = slugify(input.brandName);

    for (let attempt = 0; attempt < 5; attempt++) {
      const slug = attempt === 0 ? baseSlug : withRandomSuffix(baseSlug);
      try {
        const user = await this.prisma.$transaction(async (tx) => {
          const brand = await tx.brand.create({ data: { name: input.brandName, slug } });
          await tx.rule.createMany({ data: defaultRuleRows(brand.id) });
          return tx.user.create({
            data: {
              brandId: brand.id,
              email: input.email,
              name: input.name,
              passwordHash,
              role: "OWNER",
              lastLoginAt: new Date(),
            },
            include: { brand: true },
          });
        });
        const tokens = await this.startSession(user, meta);
        return { session: toSessionResponse(user), tokens };
      } catch (error) {
        const target = uniqueViolationTarget(error);
        if (target?.includes("email")) {
          throw new ConflictException("An account with this email already exists");
        }
        if (target?.includes("slug")) continue; // slug taken: retry with a random suffix
        throw error;
      }
    }
    throw new ConflictException("Could not allocate a unique brand slug; try another name");
  }

  async login(input: LoginRequest, meta: ClientMeta): Promise<AuthResult> {
    const user = await this.prisma.user.findUnique({
      where: { email: input.email },
      include: { brand: true },
    });
    const ok = await verifyPassword(
      user?.passwordHash ?? (await dummyPasswordHash()),
      input.password,
    );
    if (!user || !ok) throw new UnauthorizedException("Invalid email or password");

    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    const tokens = await this.startSession(user, meta);
    return { session: toSessionResponse(user), tokens };
  }

  /**
   * Signs a visitor in to the public demo without a password. Only the account named in the config
   * can be entered, and only while it is a VIEWER, so a wrong setting cannot open a real account.
   */
  async enterDemo(meta: ClientMeta): Promise<AuthResult> {
    const email = this.config.DEMO_VIEWER_EMAIL;
    const user = email
      ? await this.prisma.user.findUnique({ where: { email }, include: { brand: true } })
      : null;
    if (user?.role !== "VIEWER") throw new NotFoundException("The demo is not available here");
    return { session: toSessionResponse(user), tokens: await this.startSession(user, meta) };
  }

  /**
   * Rotates a refresh token: the presented token is revoked and a new one issued in the same
   * family. Presenting a token that was already rotated means it was copied, so the whole
   * family (that login on every device it reached) is revoked.
   */
  async refresh(rawRefreshToken: string, meta: ClientMeta): Promise<AuthResult> {
    const session = await this.prisma.session.findUnique({
      where: { refreshTokenHash: sha256(rawRefreshToken) },
      include: { user: { include: { brand: true } } },
    });
    if (!session) throw new UnauthorizedException("Session expired");

    if (session.revokedAt) {
      await this.revokeFamily(session.familyId);
      throw new UnauthorizedException("Session expired");
    }
    if (session.expiresAt <= new Date()) throw new UnauthorizedException("Session expired");

    // Conditional update so two concurrent refreshes with the same token cannot both succeed.
    const { count } = await this.prisma.session.updateMany({
      where: { id: session.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (count === 0) {
      await this.revokeFamily(session.familyId);
      throw new UnauthorizedException("Session expired");
    }

    const tokens = await this.issueTokens(session.user, session.familyId, meta);
    return { session: toSessionResponse(session.user), tokens };
  }

  /** Revokes the session behind a refresh token. Idempotent; unknown tokens are ignored. */
  async logout(rawRefreshToken: string | undefined): Promise<void> {
    if (!rawRefreshToken) return;
    await this.prisma.session.updateMany({
      where: { refreshTokenHash: sha256(rawRefreshToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async me(userId: string): Promise<AuthSessionResponse> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { brand: true },
    });
    if (!user) throw new UnauthorizedException("Sign in required");
    return toSessionResponse(user);
  }

  private startSession(user: SessionUser, meta: ClientMeta): Promise<IssuedTokens> {
    return this.issueTokens(user, randomUUID(), meta);
  }

  private async issueTokens(
    user: SessionUser,
    familyId: string,
    meta: ClientMeta,
  ): Promise<IssuedTokens> {
    const refreshToken = randomToken(32);
    const refreshExpiresAt = new Date(Date.now() + this.config.REFRESH_TOKEN_TTL_DAYS * DAY_MS);
    await this.prisma.session.create({
      data: {
        brandId: user.brandId,
        userId: user.id,
        familyId,
        refreshTokenHash: sha256(refreshToken),
        expiresAt: refreshExpiresAt,
        userAgent: meta.userAgent?.slice(0, 512),
        ip: meta.ip,
      },
    });
    const accessToken = await this.tokens.signAccessToken({
      userId: user.id,
      brandId: user.brandId,
      role: user.role,
    });
    return { accessToken, refreshToken, refreshExpiresAt };
  }

  private async revokeFamily(familyId: string): Promise<void> {
    await this.prisma.session.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}

function toSessionResponse(user: {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  brand: { id: string; name: string; slug: string };
}): AuthSessionResponse {
  return {
    user: { id: user.id, email: user.email, name: user.name, role: user.role },
    brand: { id: user.brand.id, name: user.brand.name, slug: user.brand.slug },
  };
}

/** For a unique-constraint violation, the violated fields (as a string to search); else undefined. */

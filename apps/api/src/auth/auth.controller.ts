import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from "@nestjs/common";
import {
  type AuthSessionResponse,
  type LoginRequest,
  LoginRequestSchema,
  type SignupRequest,
  SignupRequestSchema,
} from "@ordershield/shared";
import type { Request, Response } from "express";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { APP_CONFIG, type AppConfig } from "../config";
import { AuthService, type ClientMeta } from "./auth.service";
import { clearAuthCookies, REFRESH_COOKIE, setAuthCookies } from "./cookies";
import { RateLimit } from "../observability/rate-limit";
import { CurrentPrincipal, Public } from "./decorators";
import type { UserPrincipal } from "./principal";

@Controller("auth")
export class AuthController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  @Public()
  @RateLimit("auth")
  @Post("signup")
  async signup(
    @Body(new ZodValidationPipe(SignupRequestSchema)) body: SignupRequest,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthSessionResponse> {
    const { session, tokens } = await this.auth.signup(body, clientMeta(req));
    setAuthCookies(res, this.config, tokens);
    return session;
  }

  @Public()
  @RateLimit("auth")
  @Post("login")
  @HttpCode(200)
  async login(
    @Body(new ZodValidationPipe(LoginRequestSchema)) body: LoginRequest,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthSessionResponse> {
    const { session, tokens } = await this.auth.login(body, clientMeta(req));
    setAuthCookies(res, this.config, tokens);
    return session;
  }

  /** Enters the public view-only demo, if this server has one. */
  @Public()
  @RateLimit("auth")
  @Post("demo")
  @HttpCode(200)
  async demo(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthSessionResponse> {
    const { session, tokens } = await this.auth.enterDemo(clientMeta(req));
    setAuthCookies(res, this.config, tokens);
    return session;
  }

  /** Exchanges the refresh cookie for a new access + refresh cookie pair. */
  @Public()
  @RateLimit("auth")
  @Post("refresh")
  @HttpCode(200)
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthSessionResponse> {
    const token = refreshCookie(req);
    if (!token) throw new UnauthorizedException("Session expired");
    try {
      const { session, tokens } = await this.auth.refresh(token, clientMeta(req));
      setAuthCookies(res, this.config, tokens);
      return session;
    } catch (error) {
      clearAuthCookies(res, this.config);
      throw error;
    }
  }

  @Public()
  @Post("logout")
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.auth.logout(refreshCookie(req));
    clearAuthCookies(res, this.config);
  }

  @Get("me")
  me(@CurrentPrincipal() principal: UserPrincipal): Promise<AuthSessionResponse> {
    return this.auth.me(principal.userId);
  }
}

function refreshCookie(req: Request): string | undefined {
  return (req.cookies as Record<string, string> | undefined)?.[REFRESH_COOKIE];
}

function clientMeta(req: Request): ClientMeta {
  return { userAgent: req.headers["user-agent"], ip: req.ip };
}

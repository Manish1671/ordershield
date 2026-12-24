import type { CookieOptions, Response } from "express";
import type { AppConfig } from "../config";

export const ACCESS_COOKIE = "os_access";
export const REFRESH_COOKIE = "os_refresh";
/** The refresh cookie is only sent to the auth routes, never to the rest of the API. */
const refreshPath = (config: AppConfig) => `${config.PUBLIC_BASE_PATH}/auth`;

export interface IssuedTokens {
  accessToken: string;
  refreshToken: string;
  refreshExpiresAt: Date;
}

function base(config: AppConfig): CookieOptions {
  return { httpOnly: true, secure: config.COOKIE_SECURE };
}

export function setAuthCookies(res: Response, config: AppConfig, tokens: IssuedTokens): void {
  res.cookie(ACCESS_COOKIE, tokens.accessToken, {
    ...base(config),
    sameSite: "lax",
    path: "/",
    maxAge: config.ACCESS_TOKEN_TTL_SECONDS * 1000,
  });
  res.cookie(REFRESH_COOKIE, tokens.refreshToken, {
    ...base(config),
    sameSite: "strict",
    path: refreshPath(config),
    expires: tokens.refreshExpiresAt,
  });
}

export function clearAuthCookies(res: Response, config: AppConfig): void {
  res.clearCookie(ACCESS_COOKIE, { ...base(config), sameSite: "lax", path: "/" });
  res.clearCookie(REFRESH_COOKIE, {
    ...base(config),
    sameSite: "strict",
    path: refreshPath(config),
  });
}

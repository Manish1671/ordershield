import { z } from "zod";

/** Roles a dashboard user can hold within their brand. Mirrors the Prisma `UserRole` enum. */
export const USER_ROLES = ["OWNER", "ADMIN", "VIEWER"] as const;
export type UserRole = (typeof USER_ROLES)[number];

const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ message: "Enter a valid email address" }));

/** At least 12 characters; length beats composition rules (NIST SP 800-63B). */
const password = z
  .string()
  .min(12, "Password must be at least 12 characters")
  .max(256, "Password must be at most 256 characters");

export const SignupRequestSchema = z.object({
  brandName: z.string().trim().min(2).max(100),
  name: z.string().trim().min(1).max(100),
  email,
  password,
});
export type SignupRequest = z.infer<typeof SignupRequestSchema>;

export const LoginRequestSchema = z.object({
  email,
  // No length rules on login: never reveal password policy details to a guesser.
  password: z.string().min(1).max(256),
});
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}

export interface AuthBrand {
  id: string;
  name: string;
  slug: string;
}

/** Body returned by signup, login and GET /auth/me. Tokens travel only in httpOnly cookies. */
export interface AuthSessionResponse {
  user: AuthUser;
  brand: AuthBrand;
}

export const CreateApiKeyRequestSchema = z.object({
  name: z.string().trim().min(1).max(100),
});
export type CreateApiKeyRequest = z.infer<typeof CreateApiKeyRequestSchema>;

export interface ApiKeySummary {
  id: string;
  name: string;
  /** Non-secret start of the key, e.g. "osk_3f9a2c1b7d4e". */
  prefix: string;
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
}

/** Returned once, at creation. `key` is never retrievable again. */
export interface CreatedApiKey extends ApiKeySummary {
  key: string;
}

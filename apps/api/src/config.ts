import { z } from "zod";

/** Dev-only fallback so `pnpm dev` works without a .env. Rejected when NODE_ENV=production. */
export const DEV_JWT_SECRET = "dev-only-insecure-jwt-secret-change-me-0000";

const booleanFromString = z
  .enum(["true", "false"])
  .transform((v) => v === "true")
  .optional();

const EnvSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    API_PORT: z.coerce.number().int().positive().default(4000),
    DATABASE_URL: z
      .string()
      .default("postgresql://ordershield:ordershield@localhost:5432/ordershield"),
    REDIS_URL: z.string().default("redis://localhost:6379"),
    /** Origin of the merchant dashboard, allowed to call the API with cookies. */
    WEB_ORIGIN: z.string().default("http://localhost:3000"),
    /** HMAC secret for access-token JWTs. At least 32 characters. */
    JWT_ACCESS_SECRET: z.string().min(32).default(DEV_JWT_SECRET),
    ACCESS_TOKEN_TTL_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .default(15 * 60),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
    /** Send cookies only over HTTPS. Defaults to true in production. */
    COOKIE_SECURE: booleanFromString,
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === "production" && env.JWT_ACCESS_SECRET === DEV_JWT_SECRET) {
      ctx.addIssue({
        code: "custom",
        path: ["JWT_ACCESS_SECRET"],
        message: "JWT_ACCESS_SECRET must be set to a real secret in production",
      });
    }
  })
  .transform((env) => ({
    ...env,
    COOKIE_SECURE: env.COOKIE_SECURE ?? env.NODE_ENV === "production",
  }));

export type AppConfig = z.infer<typeof EnvSchema>;

/** Parses and validates environment variables once at startup; fails fast on bad config. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  return EnvSchema.parse(env);
}

export const APP_CONFIG = Symbol("APP_CONFIG");

import { z } from "zod";

/** Dev-only fallback so `pnpm dev` works without a .env. Rejected when NODE_ENV=production. */
export const DEV_JWT_SECRET = "dev-only-insecure-jwt-secret-change-me-0000";
/** Dev-only 32-byte AES key (base64). Rejected when NODE_ENV=production. */
export const DEV_DATA_ENCRYPTION_KEY = "ZGV2LW9ubHktaW5zZWN1cmUtZGF0YS1rZXktMDAwMDA=";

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
    /** Python risk service (live address-quality checks on the customer page). */
    RISK_SERVICE_URL: z.string().default("http://localhost:8000"),
    /** BullMQ key prefix; tests use their own so a running worker never sees test jobs. */
    QUEUE_PREFIX: z.string().default("ordershield"),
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
    /**
     * Base64 32-byte key for AES-256-GCM encryption of secrets at rest (store webhook secrets).
     * Generate with `openssl rand -base64 32`.
     */
    DATA_ENCRYPTION_KEY: z
      .string()
      .default(DEV_DATA_ENCRYPTION_KEY)
      .refine((v) => Buffer.from(v, "base64").length === 32, "must be 32 bytes, base64-encoded"),
    /**
     * Online payments for the COD -> prepaid offer. "mock" simulates checkout locally (not allowed
     * in production); "razorpay" needs test- or live-mode keys from the Razorpay dashboard.
     */
    PAYMENT_PROVIDER: z.enum(["mock", "razorpay"]).default("mock"),
    /** Lets a public demo use the mock provider in production. Never set it where orders are real. */
    ALLOW_MOCK_PAYMENTS: booleanFromString,
    RAZORPAY_KEY_ID: z.string().optional(),
    RAZORPAY_KEY_SECRET: z.string().optional(),
    /** Secret set on the Razorpay webhook (Dashboard > Webhooks), for X-Razorpay-Signature. */
    RAZORPAY_WEBHOOK_SECRET: z.string().optional(),
    /**
     * View-only account that anyone may enter without a password (public demo). Unset: no demo.
     * Create it with `pnpm db:seed`.
     */
    DEMO_VIEWER_EMAIL: z
      .string()
      .trim()
      .toLowerCase()
      .optional()
      .transform((v) => v || undefined),
    /** "json" (one JSON object per line, for log shipping) or "pretty". Default: json in production. */
    LOG_FORMAT: z.enum(["json", "pretty"]).optional(),
    /** If set, GET /metrics needs `Authorization: Bearer <METRICS_TOKEN>`. */
    METRICS_TOKEN: z.string().min(16).optional(),
    /** Requests per client IP per minute; 0 disables a limit. */
    RATE_LIMIT_AUTH_PER_MINUTE: z.coerce.number().int().min(0).default(10),
    RATE_LIMIT_PUBLIC_PER_MINUTE: z.coerce.number().int().min(0).default(60),
    RATE_LIMIT_WEBHOOK_PER_MINUTE: z.coerce.number().int().min(0).default(6000),
    /** Reverse-proxy hops in front of the API (for the client IP used by rate limits). */
    TRUST_PROXY: z.coerce.number().int().min(0).default(0),
    /**
     * Path the browser reaches this API under, when the web app proxies it (e.g. "/backend").
     * Empty when the API has its own host.
     */
    PUBLIC_BASE_PATH: z
      .string()
      .regex(/^(\/[\w-]+)*$/, 'must be empty or like "/backend"')
      .default(""),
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
    if (env.NODE_ENV === "production" && env.DATA_ENCRYPTION_KEY === DEV_DATA_ENCRYPTION_KEY) {
      ctx.addIssue({
        code: "custom",
        path: ["DATA_ENCRYPTION_KEY"],
        message: "DATA_ENCRYPTION_KEY must be set to a real key in production",
      });
    }
  })
  .superRefine((env, ctx) => {
    if (env.PAYMENT_PROVIDER === "razorpay" && (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET)) {
      ctx.addIssue({
        code: "custom",
        path: ["RAZORPAY_KEY_ID"],
        message: "PAYMENT_PROVIDER=razorpay needs RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET",
      });
    }
    if (
      env.PAYMENT_PROVIDER === "mock" &&
      env.NODE_ENV === "production" &&
      !env.ALLOW_MOCK_PAYMENTS
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["PAYMENT_PROVIDER"],
        message: "The mock payment provider is not allowed in production",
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

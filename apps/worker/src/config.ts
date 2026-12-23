import { z } from "zod";

/** Dev-only fallback; rejected when NODE_ENV=production. */
export const DEV_LINK_SIGNING_SECRET = "dev-only-insecure-link-signing-secret-0000";

const EnvSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    WORKER_HEALTH_PORT: z.coerce.number().int().positive().default(4100),
    /** "json" (one JSON object per line) or "pretty". Default: json in production. */
    LOG_FORMAT: z.enum(["json", "pretty"]).optional(),
    REDIS_URL: z.string().default("redis://localhost:6379"),
    /** BullMQ key prefix; must match the api's. */
    QUEUE_PREFIX: z.string().default("ordershield"),
    DATABASE_URL: z
      .string()
      .default("postgresql://ordershield:ordershield@localhost:5432/ordershield"),
    RISK_SERVICE_URL: z.string().default("http://localhost:8000"),
    /** Concurrency of the order-scoring queue. */
    ORDERS_CONCURRENCY: z.coerce.number().int().positive().default(8),
    /** Public base URL of the web app; customer links point at ${PUBLIC_WEB_URL}/v/<token>. */
    PUBLIC_WEB_URL: z.string().default("http://localhost:3000"),
    /**
     * Secret for deriving verification-link tokens (HMAC of the verification id), so reminders can
     * rebuild the link while the database stores only a hash of it. At least 32 characters.
     */
    LINK_SIGNING_SECRET: z.string().min(32).default(DEV_LINK_SIGNING_SECRET),
    /** "log" records messages in the outbox without sending (dev); real providers need credentials. */
    MESSAGE_PROVIDER_EMAIL: z.enum(["log", "smtp"]).default("log"),
    MESSAGE_PROVIDER_SMS: z.enum(["log", "twilio"]).default("log"),
    MESSAGE_PROVIDER_WHATSAPP: z.enum(["log", "twilio"]).default("log"),
    SMTP_URL: z.string().default("smtp://localhost:1025"),
    EMAIL_FROM: z.string().default("OrderShield <no-reply@ordershield.test>"),
    TWILIO_ACCOUNT_SID: z.string().optional(),
    TWILIO_AUTH_TOKEN: z.string().optional(),
    TWILIO_FROM_SMS: z.string().optional(),
    TWILIO_FROM_WHATSAPP: z.string().optional(),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === "production" && env.LINK_SIGNING_SECRET === DEV_LINK_SIGNING_SECRET) {
      ctx.addIssue({
        code: "custom",
        path: ["LINK_SIGNING_SECRET"],
        message: "must be set in production",
      });
    }
    const twilio =
      env.MESSAGE_PROVIDER_SMS === "twilio" || env.MESSAGE_PROVIDER_WHATSAPP === "twilio";
    if (twilio && (!env.TWILIO_ACCOUNT_SID || !env.TWILIO_AUTH_TOKEN)) {
      ctx.addIssue({
        code: "custom",
        path: ["TWILIO_ACCOUNT_SID"],
        message: "Twilio provider needs TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN",
      });
    }
  });

export type WorkerConfig = z.infer<typeof EnvSchema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): WorkerConfig {
  return EnvSchema.parse(env);
}

export const WORKER_CONFIG = Symbol("WORKER_CONFIG");

/** BullMQ wants host/port options; derive them from a redis:// URL. */
export function redisConnectionFromUrl(url: string): {
  host: string;
  port: number;
  password?: string;
  username?: string;
} {
  const u = new URL(url);
  return {
    host: u.hostname,
    port: u.port ? Number(u.port) : 6379,
    ...(u.password ? { password: decodeURIComponent(u.password) } : {}),
    ...(u.username ? { username: decodeURIComponent(u.username) } : {}),
  };
}

import { z } from "zod";

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  API_PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z
    .string()
    .default("postgresql://ordershield:ordershield@localhost:5432/ordershield"),
  REDIS_URL: z.string().default("redis://localhost:6379"),
});

export type AppConfig = z.infer<typeof EnvSchema>;

/** Parses and validates environment variables once at startup; fails fast on bad config. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  return EnvSchema.parse(env);
}

export const APP_CONFIG = Symbol("APP_CONFIG");

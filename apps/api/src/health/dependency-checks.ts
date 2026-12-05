import { Redis } from "ioredis";
import { Pool } from "pg";

/** A named probe for an external dependency. Resolves true when reachable. */
export interface DependencyCheck {
  readonly name: string;
  check(): Promise<boolean>;
  close(): Promise<void>;
}

export const DEPENDENCY_CHECKS = Symbol("DEPENDENCY_CHECKS");

export function postgresCheck(url: string): DependencyCheck {
  const pool = new Pool({ connectionString: url, max: 1, connectionTimeoutMillis: 2000 });
  return {
    name: "database",
    async check() {
      try {
        await pool.query("SELECT 1");
        return true;
      } catch {
        return false;
      }
    },
    close: () => pool.end(),
  };
}

export function redisCheck(url: string): DependencyCheck {
  const redis = new Redis(url, {
    lazyConnect: true,
    maxRetriesPerRequest: 1,
    connectTimeout: 2000,
  });
  redis.on("error", () => undefined); // surfaced through check() instead
  return {
    name: "redis",
    async check() {
      try {
        if (redis.status === "wait" || redis.status === "end") await redis.connect();
        return (await redis.ping()) === "PONG";
      } catch {
        return false;
      }
    },
    close: async () => {
      redis.disconnect();
    },
  };
}

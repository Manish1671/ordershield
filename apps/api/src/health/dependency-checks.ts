import { Redis } from "ioredis";
import type { PrismaClient } from "../generated/prisma/client";

/** A named probe for an external dependency. Resolves true when reachable. */
export interface DependencyCheck {
  readonly name: string;
  check(): Promise<boolean>;
  close(): Promise<void>;
}

export const DEPENDENCY_CHECKS = Symbol("DEPENDENCY_CHECKS");

export function postgresCheck(prisma: PrismaClient): DependencyCheck {
  return {
    name: "database",
    async check() {
      try {
        await prisma.$queryRaw`SELECT 1`;
        return true;
      } catch {
        return false;
      }
    },
    // The client is owned (and disconnected) by PrismaModule.
    close: async () => undefined,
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

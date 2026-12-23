import {
  type CanActivate,
  type ExecutionContext,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  type OnApplicationShutdown,
  SetMetadata,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request, Response } from "express";
import { Redis } from "ioredis";
import { APP_CONFIG, type AppConfig } from "../config";
import { rateLimited } from "./metrics";

export type RateLimitBucket = "auth" | "public" | "webhook";
const RATE_LIMIT = "ordershield:rate-limit";
const WINDOW_MS = 60_000;

/** Limits a controller or route per client IP and minute (limits come from config). */
export const RateLimit = (bucket: RateLimitBucket) => SetMetadata(RATE_LIMIT, bucket);

export const RATE_LIMIT_REDIS = Symbol("RATE_LIMIT_REDIS");

/** The part of ioredis the limiter uses (lets tests pass a fake). */
export interface CounterStore {
  incrWithExpiry(key: string, ttlMs: number): Promise<number>;
}

export class RedisCounterStore implements CounterStore, OnApplicationShutdown {
  private readonly redis: Redis;

  constructor(url: string) {
    // Short timeouts: a slow or absent Redis must not hold up requests (the guard fails open).
    this.redis = new Redis(url, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      commandTimeout: 500,
    });
    this.redis.on("error", () => undefined);
    void this.redis.connect().catch(() => undefined);
  }

  async incrWithExpiry(key: string, ttlMs: number): Promise<number> {
    const result = await this.redis.multi().incr(key).pexpire(key, ttlMs, "NX").exec();
    const count = result?.[0]?.[1];
    if (typeof count !== "number") throw new Error("Rate limit counter unavailable");
    return count;
  }

  async onApplicationShutdown(): Promise<void> {
    this.redis.disconnect();
  }
}

/**
 * Fixed one-minute windows counted in Redis, so the limit holds across API instances. If Redis is
 * unreachable the request is let through (and logged): availability over strictness here.
 */
@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly logger = new Logger(RateLimitGuard.name);

  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(RATE_LIMIT_REDIS) private readonly store: CounterStore,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const bucket = this.reflector.getAllAndOverride<RateLimitBucket | undefined>(RATE_LIMIT, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!bucket) return true;
    const limit = {
      auth: this.config.RATE_LIMIT_AUTH_PER_MINUTE,
      public: this.config.RATE_LIMIT_PUBLIC_PER_MINUTE,
      webhook: this.config.RATE_LIMIT_WEBHOOK_PER_MINUTE,
    }[bucket];
    if (limit <= 0) return true;

    const req = context.switchToHttp().getRequest<Request>();
    const now = Date.now();
    const window = Math.floor(now / WINDOW_MS);
    const key = `${this.config.QUEUE_PREFIX}:rl:${bucket}:${req.ip ?? "unknown"}:${window}`;
    let count: number;
    try {
      count = await this.store.incrWithExpiry(key, WINDOW_MS + 1000);
    } catch (error) {
      this.logger.warn(`Rate limiter unavailable, allowing request: ${String(error)}`);
      return true;
    }
    if (count <= limit) return true;

    rateLimited.inc({ bucket });
    const retryAfter = Math.ceil(((window + 1) * WINDOW_MS - now) / 1000);
    context.switchToHttp().getResponse<Response>().setHeader("retry-after", String(retryAfter));
    throw new HttpException(
      "Too many requests, please try again shortly",
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}

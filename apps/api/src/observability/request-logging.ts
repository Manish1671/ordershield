import { randomUUID } from "node:crypto";
import { Logger } from "@nestjs/common";
import type { NextFunction, Request, Response } from "express";
import type { AuthenticatedRequest } from "../auth/principal";
import { httpDuration } from "./metrics";

const logger = new Logger("HTTP");
const VALID_ID = /^[\w.-]{8,100}$/;
const QUIET = new Set(["/health", "/metrics"]);

export type RequestWithId = Request & { requestId?: string };

/**
 * Gives every request an id (kept from an incoming `X-Request-Id`, else new), echoes it in the
 * response, logs one line per request and records the latency histogram. Routes are logged and
 * measured by template (`/orders/:id`), never by raw path, so ids and tokens stay out of both.
 */
export function requestLogging(req: RequestWithId, res: Response, next: NextFunction): void {
  const incoming = req.header("x-request-id");
  const requestId = incoming && VALID_ID.test(incoming) ? incoming : randomUUID();
  req.requestId = requestId;
  res.setHeader("x-request-id", requestId);
  const started = process.hrtime.bigint();

  res.on("finish", () => {
    const seconds = Number(process.hrtime.bigint() - started) / 1e9;
    const route = req.route ? `${req.baseUrl}${(req.route as { path: string }).path}` : "unmatched";
    httpDuration.observe({ method: req.method, route, status: String(res.statusCode) }, seconds);
    if (QUIET.has(route)) return;
    const principal = (req as AuthenticatedRequest).principal;
    const line = {
      requestId,
      method: req.method,
      route,
      status: res.statusCode,
      durationMs: Math.round(seconds * 1000),
      brandId: principal?.brandId,
    };
    if (res.statusCode >= 500) logger.error(line);
    else if (res.statusCode >= 400) logger.warn(line);
    else logger.log(line);
  });
  next();
}

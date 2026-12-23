import { createServer, type Server } from "node:http";
import { buildHealthResponse, type HealthResponse } from "@ordershield/shared";
import type { Registry } from "prom-client";

const VERSION = process.env.npm_package_version ?? "0.0.0";

/**
 * The worker has no HTTP API, so it exposes a tiny server for orchestrators and Prometheus:
 * GET /health and GET /metrics. `isRedisUp` and the registry are injected for testability.
 */
export function createHealthServer(isRedisUp: () => Promise<boolean>, metrics?: Registry): Server {
  return createServer((req, res) => {
    if (req.method === "GET" && req.url === "/metrics" && metrics) {
      metrics.metrics().then(
        (text) => res.writeHead(200, { "content-type": metrics.contentType }).end(text),
        () => res.writeHead(500).end(),
      );
      return;
    }
    if (req.method !== "GET" || req.url !== "/health") {
      res.writeHead(404).end();
      return;
    }
    void isRedisUp()
      .catch(() => false)
      .then((up) => {
        const body: HealthResponse = buildHealthResponse("worker", VERSION, {
          redis: up ? "up" : "down",
        });
        res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(body));
      });
  });
}

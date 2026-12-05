import { createServer, type Server } from "node:http";
import { buildHealthResponse, type HealthResponse } from "@ordershield/shared";

const VERSION = process.env.npm_package_version ?? "0.0.0";

/**
 * The worker has no HTTP API, so it exposes a tiny health server for
 * docker-compose / orchestrators. `isRedisUp` is injected for testability.
 */
export function createHealthServer(isRedisUp: () => Promise<boolean>): Server {
  return createServer((req, res) => {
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

# Performance

Measured on 2026-12-23 with synthetic orders from the simulator. These numbers describe one laptop
running everything at once (load generator included); they are not a production capacity claim.

**Setup:** AMD Ryzen 7 4800H (8 cores / 16 threads), 16 GB RAM, Windows 11. One API process and one
worker process (Node 24, job concurrency 8) on the host; Postgres 17, Redis 8 and the risk service in
Docker. Fresh database per variant, 300 warm-up orders, webhook rate limit off.

## Results

Each order is a signed webhook that is verified, validated, and stored in one transaction. The worker
then scores it, runs the brand's rules and starts a customer verification where needed.

| Load                                   | Webhook p50 | Webhook p95 | Webhook throughput | End to end     |
| -------------------------------------- | ----------- | ----------- | ------------------ | -------------- |
| 4 requests in flight (2 × 400 orders)  | 49–54 ms    | 72–83 ms    | 69–77 req/s        | 45–47 orders/s |
| 32 requests in flight (3 × 600 orders) | 336–361 ms  | 413–557 ms  | 82–91 req/s        | 45–50 orders/s |

No request or job failed. "End to end" is orders divided by the time from the first request until the
worker had scored the last one. At 32 in flight the API is saturated, so latency there is mostly
queueing.

## Finding and fixing the first bottleneck

1. **The database was not the limit.** No sequential scans over large tables, 0.8 ms round trips,
   and over 7,000 trivial queries/s across 32 connections.
2. **CPU was.** Profiles of both Node processes showed under 4% idle time, with 36% (API) and 40%
   (worker) of samples inside the Prisma client. Fewer ORM calls per order is what helps.
3. **The worker built the scoring request twice per order**, repeating six history queries. Passing
   the first result along removed them.

| 3 × 600 orders, 32 in flight, medians | Before      | After       |
| ------------------------------------- | ----------- | ----------- |
| End-to-end throughput                 | 41 orders/s | 49 orders/s |
| Average scoring job                   | 188 ms      | 153 ms      |

Because the limit is CPU per process, the next step would be more API and worker processes. That has
not been measured yet.

## Reproduce

With the stack running and `RATE_LIMIT_WEBHOOK_PER_MINUTE=0` set for the API:

```bash
pnpm build
node apps/simulator/dist/cli.js setup --email <owner email> --password <password>
node apps/simulator/dist/cli.js load -n 600 --concurrency 32
```

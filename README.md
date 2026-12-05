# OrderShield

> Work in progress. A multi-tenant SaaS that helps Indian D2C e-commerce brands cut failed
> cash-on-delivery orders (RTO) with risk scoring, address intelligence, customer verification and
> COD-to-prepaid nudges.

**Stack:** Next.js · NestJS · Prisma/PostgreSQL · BullMQ/Redis · Python FastAPI · pnpm + Turborepo ·
Docker Compose

## Quick start

Requirements: Node 24+, pnpm 11, Docker, Python 3.12+ (only for running the risk service outside
Docker).

```bash
# Everything in containers
docker compose up --build

# Or local dev with hot reload
cp .env.example .env
pnpm install
pnpm setup:py
pnpm infra:up      # postgres + redis
pnpm db:migrate    # apply migrations
pnpm db:seed       # demo brand + owner (dev credentials in .env.example)
pnpm dev
```

Health endpoints: web <http://localhost:3000/api/health>, api <http://localhost:4000/health>,
worker <http://localhost:4100/health>, risk <http://localhost:8000/health>.

Checks: `pnpm lint`, `pnpm typecheck`, `pnpm test`. The api tests run against a real Postgres
(a separate `ordershield_test` database, created and migrated automatically), so start it first
with `pnpm infra:up`.

## Repository layout

```
apps/
  web/        Next.js merchant dashboard + customer pages
  api/        NestJS REST API
  worker/     NestJS + BullMQ background jobs
  simulator/  CLI that sends synthetic orders
packages/
  shared/     Shared types + zod schemas
services/
  risk/       Python FastAPI risk service
```

A full write-up, architecture diagram and demo will land in Phase 10. Progress is tracked in
[PROGRESS.md](PROGRESS.md).

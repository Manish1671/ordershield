# Progress

## Done

### Phase 0: Setup (2026-12-05)

- pnpm workspaces + Turborepo monorepo with root scripts `dev`, `build`, `lint`, `test`,
  `typecheck` (plus `format`, `setup:py`, `infra:up`, `docker:up`).
- "Hello" versions of every app, each with a health endpoint returning the shared
  `HealthResponse` shape:
  - `apps/api` (NestJS): `GET /health`, probes postgres and redis; zod-validated env config.
  - `apps/worker` (NestJS standalone + BullMQ): `system` queue with a placeholder `ping`
    processor; small HTTP server for `GET /health` (redis status).
  - `apps/web` (Next.js 16 App Router + Tailwind 4): landing page, `GET /api/health`.
  - `services/risk` (FastAPI, Python 3.12 in Docker): `GET /health`.
  - `apps/simulator` (commander CLI): `ping` command that validates the API health response.
  - `packages/shared`: zod `HealthResponseSchema` + `buildHealthResponse`.
- `docker-compose.yml`: postgres 17, redis 8, api, worker, web, risk, with healthchecks and
  `depends_on: service_healthy`. Simulator is a one-shot tool behind the `tools` profile.
- ESLint (flat config) + Prettier for TS; ruff + mypy (strict) + pytest for Python.
- Tests: 14 Vitest tests across shared/api/worker/web/simulator, 2 pytest tests.
- README.md, `.env.example`, `.gitignore`.

**Verified on 2026-12-05 (Windows 11, Docker 29.6):** `docker compose up --build` brought all six
containers to `healthy`; all four health endpoints returned `status: ok` (api reported
`database: up, redis: up`); `docker compose run --rm simulator ping` succeeded; the worker log
showed the startup `ping` job being processed. `pnpm lint`, `pnpm typecheck`, `pnpm test` and
`pnpm format:check` all pass.

## Next

**Phase 1: Data model + auth + tenancy**

- Add Prisma to `apps/api` (schema, migrations, seed); core tables: Brand (tenant), User,
  Membership, ApiKey, Order, Customer, Address.
- Central tenant isolation (e.g. a Prisma client extension that injects `brandId` from request
  context, plus Postgres row-level security as a backstop) with tests proving cross-tenant reads fail.
- Auth: merchant login (sessions or JWT) + per-brand API keys for webhooks.
- Switch the api health DB probe from `pg` to Prisma.

## Known issues

- One Docker image is built for all Node apps (includes every app's build output); fine for local
  dev, to be split into slim per-app images in Phase 10.
- Containers run built output, so there is no hot reload inside Docker; use `pnpm dev` with
  `pnpm infra:up` for that.
- Local Python on the dev machine is 3.14 while the Docker image (the target) is 3.12;
  `requires-python >= 3.12` and ruff/mypy target 3.12.

## Decisions log

| Date       | Decision                                                                      | Why                                                                                                      |
| ---------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| 2026-12-05 | TypeScript pinned to 6.0.x (not 7)                                            | typescript-eslint 8.x supports `<6.1`.                                                                   |
| 2026-12-05 | ESLint pinned to 9.x (not 10)                                                 | eslint-config-next's react/import/jsx-a11y plugins do not support ESLint 10 yet.                         |
| 2026-12-05 | Vitest for all TS tests (NestJS via `unplugin-swc`)                           | One test runner across the monorepo; SWC emits the decorator metadata Nest DI needs.                     |
| 2026-12-05 | Prisma deferred to Phase 1; Phase 0 api health uses `pg` + `ioredis` directly | Phase 0 has no data model; Prisma 7 setup belongs with the schema work.                                  |
| 2026-12-05 | Node packages compile to CommonJS (`module: NodeNext`)                        | Simplest interop for NestJS and for Next consuming `@ordershield/shared`.                                |
| 2026-12-05 | Worker exposes health via a plain `node:http` server                          | It is a standalone Nest context with no HTTP layer; keeps it lightweight.                                |
| 2026-12-05 | Simulator is behind a compose `tools` profile                                 | It is a one-shot CLI, not a long-running service; `docker compose up` would otherwise show it as exited. |
| 2026-12-05 | Python scripts run through `services/risk/scripts/py.mjs`                     | Lets turbo run ruff/mypy/pytest from the venv identically on Windows and Unix.                           |
| 2026-12-05 | Starlette test client uses `httpx2`                                           | Starlette deprecated `httpx` for its TestClient.                                                         |

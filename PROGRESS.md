# Progress

## Done

### Lost customer messages (2026-12-27)

- Fixed: if the worker stopped between saving "awaiting customer" and queueing the message, the customer
  was never contacted and nothing picked the order up again. The verification is now saved in the same
  transaction as the order, and the sweeper queues first messages that were lost
  (`ordershield_verifications_swept_total`).
- `test/lost-message.test.ts` reproduces both failure points; it failed on the old code. 303 tests pass.

### Free hosting for the demo (2026-12-24)

- The code is on GitHub and its CI passes. The demo is prepared for three free plans (Vercel, Render,
  Neon), with steps and limits in `docs/free-hosting.md`. Live since 2026-12-27 at
  https://ordershield-pi.vercel.app.
- `docker/backend.Dockerfile` runs the api, worker, risk service and Redis in one container. `render.yaml` and
  `apps/web/vercel.json` hold the settings. Tested locally with 512 MB of memory and 0.1 CPU.
- The browser reaches the API through the web app (`/backend`), with `PUBLIC_BASE_PATH` for the cookies.
- On every start the demo adds the synthetic orders missing since the last one (`src/demo/fill.ts`).
- `ALLOW_MOCK_PAYMENTS` lets a demo use practice payments in production; without it the API still
  refuses to start with the mock provider.

### Public demo, ready to go live (2026-12-23)

- "See the live demo" (`POST /auth/demo`) signs a visitor in to the demo brand as a VIEWER, with no
  password. It is off unless `DEMO_VIEWER_EMAIL` and `NEXT_PUBLIC_DEMO` are set, and refuses any account
  that is not a VIEWER. Tests check that a visitor can read every page and that changes are refused.
- `pnpm db:seed` creates the view-only user, and runs in production unless given the example password.
- The production stack has a `simulator` tool. `sim respond` waits when the API rate limits it.
- Rehearsed the steps in `docs/deployment.md` on this machine with a throwaway copy of the production
  stack: 200 synthetic orders, HTTPS, demo entry over the API. Not deployed yet.

### Rule pictures, a living sky and walking between pages (2026-12-23)

- Each rule is a card that reads "when this, then that", with a drawing for every condition and action
  (`components/rule-art.tsx`; `lib/rule-picture.ts` picks the drawing). The wording is unchanged.
- The sky has drifting clouds, a swaying kite and birds now and then. In light mode it follows the
  viewer's clock: pale in the morning, golden before sunset.
- Empty pages show a closed shop with a sleeping cat, or an empty letterbox. The cat also sleeps on the
  overview when no order is waiting. A shutter rolls up while the overview loads.
- Moving between dashboard pages walks along the street, in the direction of the menu (`lib/walk.ts`).
- "Reduce motion" turns all of this movement off.
- Fixed: the browser tab could show the site's name instead of the page's after moving between pages.

### The order page as a road (2026-12-23)

- An order opens onto one road (`components/order-road.tsx`): the shop, a scale showing the score, a
  phone booth where the customer is asked, a barrier for the decision, and the customer's door. The
  parcel stands where the order is; approving lifts the barrier and the courier rides through.
- `whereabouts` in `lib/journey.ts` picks the place and one plain sentence. It says "on its way" only
  for a shipped order. The steps under the road carry the same facts as text.
- Phones show the stretch of road around the parcel.
- Fixed: an order decided before the customer answered no longer says they did not reply in time.
- Cancelling on this page now asks first, as it does elsewhere.

### Living street and the customer's front door (2026-12-23)

- **Overview:** the courier reacts to real orders. A new order (checked every 8 seconds) brings them
  in with a parcel and a note saying whose it is; an approval sends them off; a cancellation returns
  the parcel to the shop. Orders that arrive during a trip wait for the next one
  (`lib/street-trips.ts`, tested).
- **Deciding on the overview:** held parcels have Approve and Cancel under them, and are stamped
  before they leave the row. Cancelling still asks first.
- **Customer page:** it opens on the customer's own front door, with their house number on the plate
  ("?" when the address needs fixing). The door opens and the parcel is stamped when they confirm.
- With reduced motion switched on, each trip jumps to its end; the note and the stamps still show.

### Frontend, new visual direction (2026-12-23)

- **Why:** the earlier passes improved the content, but the frame was still a standard admin template
  (sidebar, row of number cards, boxes on grey).
- **The street:** every page opens onto an Indian street drawn in code (`components/street.tsx`):
  afternoon in light mode, night with lit windows in dark mode. Each part of the app has its own
  stretch of it. A courier rides in once when the overview, home or sign-in page opens.
- **Frame:** the sidebar became a top bar over the scene (still a drawer on small screens), with
  search, theme and account in one pill.
- **Overview:** the headline says how many orders need a decision; those orders are shown as labelled
  parcels. Key numbers have no boxes, and each section is a full-width colour band.
- **Home, sign-in and 404 pages** use the same scene. The scoring demo has its own panel on the home
  page.
- Band colours are decoration only. In the data, green, amber and red still mean risk or outcome.

### Frontend, second pass (2026-12-23)

- **Home page:** one parcel, drawn with CSS 3D, is followed from checkout to the door while scrolling.
  Its scores come from the same demo rules as the hero.
- **Overview:** a flow chart of every order (score, what happened, where it is now; `flow` in
  `/analytics/overview`), a tile map of India with PIN regions and a ranking, and live refresh.
- **Orders:** quick view beside the list, keyboard control (J, K, A, X, Enter, Esc), new orders appear
  by themselves, and a filter by state. Search also finds customer names.
- **Everywhere:** command palette (Ctrl K or /), toasts after decisions, history in plain words.
- **Messages:** conversations shown as they look on the customer's phone, with the answer.
- **Customer page:** Hindi and English, and a stamped parcel once the order is confirmed or paid.
- **Fixed on the way:** the browser tab lost its title when a filter changed. The faces of the 3D box
  showed gaps in one headless Chrome render of the home page; the cause was not pinned down, but the
  box is now drawn at one fixed size and scaled as a whole, and the same render is clean.
- Verified: 255 tests, lint, typecheck and the production image pass. Checked in a browser: every
  dashboard page at desktop width; home, orders, messages, order and customer pages at phone width;
  dark mode on the home, sign-in, overview and order pages; reduced motion on the home page; a live
  order arriving; approving from the keyboard; confirming an order in Hindi.

### Frontend redesign (2026-12-23)

- **Design system:** colour tokens for light and dark mode in `globals.css`, self-hosted fonts (Anek
  Latin, Instrument Sans), shared components in `components/`. Green, amber and red only ever mean
  risk or outcome, so the brand colour is blue. Chart colours were checked for colour blindness.
- **New:** home page with a live scoring demo, sign-in and sign-up, app shell with a phone menu, order
  tracking line and score breakdown, form-based rule editor (JSON still available), PIN heatmap,
  chart/table switch, 404 page. The customer page was redesigned for phones first.
- **Fixed on the way:**
  - Requests that found the session expired at the same moment each refreshed it. The API treats a
    reused refresh token as theft, so users were signed out. They now share one refresh.
  - The customer's "paid" page showed the price before the discount. The API now returns `paidPaise`.
- The scoring demo uses 36 results recorded from the risk service (`score-demo.fixture.json`). Record
  them again if the scoring points change.
- Verified: 240 tests, lint, typecheck and builds pass. Dashboard pages were checked in a browser at
  desktop and phone widths, dark mode on the main pages, and the address fix → mock payment journey
  on a phone width.

### Phase 10, part 1: Ready to publish (2026-12-23)

- **Simulated customers:** `sim respond` answers verification links (confirm, fix the address, pay with
  the mock provider, cancel or ignore) from documented assumptions, so the funnel has data.
- **Production stack:** `docker-compose.prod.yml` + Caddy (HTTPS, only ports 80/443 public, required
  secrets without defaults). Checked on this machine with `*.localhost` domains: HTTPS login page,
  Secure cookies, `/metrics` hidden, 20 synthetic orders processed without errors. Not deployed yet.
- **Docs:** README with screenshots, `docs/architecture.md`, `docs/deployment.md`.

### Phase 9: Testing, load testing, observability, CI (2026-12-23)

- **Logs:** one JSON line per request with request id, route template, status, duration and brand;
  ids and link tokens never reach the logs. Incoming `X-Request-Id` values are kept when sane.
- **Metrics:** `GET /metrics` on the API (optional bearer token) and worker: request and job
  durations, orders ingested, webhook rejections, payments, outcomes, rate limiting, queue depth.
  `docker compose --profile monitoring up -d` adds Prometheus and a provisioned Grafana dashboard
  on <http://localhost:3001>.
- **Hardening:** per-IP rate limits on auth, public and webhook routes (Redis counters, fail open);
  security headers on the API (helmet) and web app; patched two high-severity advisories in
  packages pulled in by the Prisma CLI (`pnpm audit --prod` is clean); git history scanned for
  common secret formats, none found.
- **Resilience:** a sweeper re-queues orders stuck in RECEIVED. Fixed: with Redis down, BullMQ held
  the store's webhook open indefinitely; the wait is now capped at 1 second and the order
  is scored once Redis returns (checked by stopping Redis on the running stack). Postgres and Redis now restart with the rest of the stack.
- **Load test:** `ordershield-sim load`; results and the first bottleneck (duplicate history queries
  in the worker) are in [docs/performance.md](docs/performance.md).
- **CI:** GitHub Actions workflow for format, lint, typecheck, tests, build and Docker images. Not
  run yet: the repository has no remote.

### Phase 8: Outcomes + ML model (2026-12-17)

- **Outcomes:** `POST /webhooks/outcomes` (store-signed, by external id) and
  `PUT /orders/:id/outcome` (dashboard) record DELIVERED / RTO for approved or confirmed orders.
  Redelivery is a no-op, a change is recorded as `outcome.corrected`. `GET
/integrations/orders/ready-to-ship` (API key) lists shipped orders still without an outcome.
- **Simulator courier:** `sim outcomes` pulls this store's ready-to-ship orders and reports a
  deterministic synthetic outcome from hidden simulation assumptions (persona, city factor,
  address quality, prepaid, address fixed). `send --days-ago/--span-days` now spreads orders over
  a time window (fixes placement times that could land in the future with large `--from`).
- **Model:** `ordershield_risk.train` reads each labelled order's latest assessment features,
  splits by order time (newest 25% held out), fits a standardised logistic regression
  (scikit-learn, training-only dependency) and evaluates it against the rules score on the same
  held-out orders. The model is saved as reviewable JSON (no pickle) and served in pure Python.
- **Serving modes:** `RISK_MODEL_MODE=rules|shadow|model`. Docker runs **shadow**: rules decide,
  the model's RTO probability is stored with every assessment and shown on the order page.
  `GET /v1/model` (and `/analytics/model`) expose the training data summary and metrics; the
  dashboard has a Risk model page.
- **First training run (synthetic):** a separate "ML Demo Brand (synthetic)", 6,000 simulated
  orders over 60 days in six batches, each followed by `sim outcomes`; 3,701 orders shipped and
  got an outcome (8.3% RTO). On the 926 newest held-out orders (7.6% RTO): model ROC AUC 0.761 vs
  rules 0.682, PR AUC 0.215 vs 0.129, RTOs caught in the riskiest 20%: 55.7% vs 35.7%, Brier
  0.066. Synthetic data from the simulator's own assumptions: this shows the pipeline works, not
  real-world accuracy. Model file: `services/risk/models/rto-model.json`.
- Verified: api tests (83) incl. outcome webhook idempotency/corrections, store scoping,
  ready-to-ship, dashboard outcomes; risk tests (29) incl. model math, JSON round trip, shadow vs
  model mode, training on generated data; simulator tests (12); browser check of the Risk model
  page, shadow probability and outcome buttons.

### Phase 7: Merchant dashboard + analytics (2026-12-17)

- **Analytics API:** `GET /analytics/overview?days=N` (orders, COD share, risk bands, statuses,
  verification funnel and response rate, COD→prepaid conversions, outcomes and RTO rate, daily
  series by risk band in IST) and `GET /analytics/pincodes?days=N` (per 3-digit PIN region:
  volume, COD, high-risk share, average score, RTO rate). Rates are `null` when there is no
  denominator, so "no data" is never shown as 0%.
- **Savings** are only estimated when the brand sets its own RTO cost per order; the formula
  (risky COD orders cancelled before shipping × that cost) is returned and shown with the number.
- **Merchant review:** `POST /orders/:id/review` (OWNER/ADMIN) approves or cancels an order that
  is on hold or awaiting the customer, closes any open customer link and records
  `merchant.approved` / `merchant.cancelled` with the note and user.
- **Dashboard (Next.js):** sign in / create account; overview (KPIs, orders per day, risk bands,
  verification funnel, prepaid, savings, PIN-region heatmap with high-risk / RTO / volume views);
  orders list (filters, search, keyset "load more"); order detail (risk reasons with weights,
  items, timeline, customer history, address quality, actions, verifications, payments, approve /
  cancel); rules (plain-English summaries, enable/disable, JSON editor validated with the shared
  schema, dry run on an order); messages outbox; stores and API keys (secrets shown once); brand
  settings. VIEWER users get read-only pages.
- Verified: api tests (79) incl. analytics counts, tenant separation of regions, review rules; web
  unit tests for formatting and rule text; browser run against the Docker stack with the seeded
  demo brand and synthetic simulator orders.

### Phase 6: COD → prepaid online payment (2026-12-17)

- **Payment model:** `payments` table (provider order id unique, amount and discount in paise,
  CREATED → PAID | FAILED), CHECK constraints (amount > 0, discount ≥ 0, PAID has `paidAt`).
- **Provider abstraction:** `PaymentProvider` with `RazorpayProvider` (Orders API, checkout
  signature `HMAC(key_secret, order_id|payment_id)`, webhook `X-Razorpay-Signature`) and a
  `MockPaymentProvider` used by default in dev/tests (moves no money; refused in production).
- **Customer flow:** the verification page shows "Pay ₹X online and save ₹Y" when a rule made a
  prepaid offer. `POST /public/verifications/:token/pay` creates (or reuses) the provider order
  for amount − discount; `/pay/confirm` verifies the checkout signature; `/pay/mock` drives the
  test checkout. Razorpay Checkout.js is loaded only when the provider is Razorpay.
- **Webhook:** `POST /webhooks/razorpay` (raw body HMAC) handles `payment.captured`, `order.paid`
  and `payment.failed`. Marking paid is idempotent, so checkout and webhook can race safely.
- **On success:** order becomes PREPAID + CONFIRMED, verification CONFIRMED, the OFFER_PREPAID
  action COMPLETED, `payment.captured` event. A failed payment leaves the order awaiting the
  customer, who can retry or keep cash on delivery.
- If the order also needed an address fix, saving the address now keeps the link open so the
  customer can still choose between paying online and cash on delivery.
- Verified: api tests (76) incl. mock flow, forged signature, idempotent capture, cross-token
  refusal, unsigned webhook; browser run on synthetic order SIM21-1077 (address fix → mock pay →
  "Paid online").

### Phases 2–5: Ingestion, risk scoring, rules engine, customer verification (2026-12-17)

Built and committed together because they share one schema change set and one worker pipeline.

- **Shared db package:** Prisma schema, migrations, generated client and the tenant-scoping
  extension moved from `apps/api` to `packages/db` (`@ordershield/db`), so the worker uses
  the same client and the same central tenant isolation. `@ordershield/db/testing` creates and
  migrates the test database for any package.
- **Phase 2, ingestion:** store CRUD (`/stores`), webhook secret `whsec_…` shown once and
  encrypted at rest (AES-256-GCM, `DATA_ENCRYPTION_KEY`), rotation. `POST /webhooks/orders`
  needs an API key **and** an HMAC signature (`X-OrderShield-Signature: t=…,v1=…` over
  `<t>.<raw body>`, 5-minute window) from the named store (`X-OrderShield-Store`), looked up
  within the key's brand. Payload validated by a zod schema; Indian mobiles normalized to E.164;
  idempotent on `(storeId, externalId)` including concurrent redelivery (201 new / 200
  duplicate). `GET /orders` (filters, search, keyset pagination) and `GET /orders/:id`.
- **Phase 2, simulator:** `setup` (signs in, creates a SIMULATOR store + API key, saves
  `.sim/config.json`) and `send` (seeded, reproducible synthetic orders: 24 cities with real PIN
  ranges, Hinglish/vague/placeholder addresses, phone formats, repeat buyers, hidden personas
  for later synthetic outcomes; paced, concurrent, signed). All products/brands labelled synthetic.
- **Phase 3, risk service:** `POST /v1/score` (additive, explainable score 0–100 with reasons:
  COD, order value, address quality, customer history, pincode RTO history smoothed toward the
  brand's own rate, fake phone/name, odd hour) and `POST /v1/address-quality` (house number,
  landmark-only, Hinglish directions, placeholders, missing locality, PIN-vs-state mismatch via
  India Post prefixes, with customer-facing suggestions). Features stored per assessment as ML
  training data. Weights are labelled starting assumptions.
- **Phase 4, rules engine:** rule conditions (all/any/not + typed comparisons over 13 order facts)
  and actions (verify, prepaid offer, address fix, hold, auto-cancel, flag) as zod schemas in
  `packages/shared`; a pure evaluator decides AUTO_CANCEL > HOLD > customer actions > approve and
  keeps overridden actions as SKIPPED. Every brand starts with four editable default rules.
  `/rules` CRUD + `POST /rules/test` dry run; `/settings` for brand settings.
- **Phase 4, worker:** `orders` queue: build features from the brand's own history → risk
  service → RiskAssessment + current risk on the order → rules (first scoring only) → actions,
  status, events → verification. `messages` queue: first message, reminders, expiry
  (brand `onExpiry`: hold/cancel/approve).
- **Phase 5, verification:** link token = HMAC(LINK_SIGNING_SECRET, verificationId), only its
  SHA-256 stored. Messages recorded in a `messages` table; providers: `log` (dev outbox), SMTP
  (Mailpit in compose), Twilio SMS/WhatsApp (needs credentials). Public API
  `/public/verifications/:token` (view, confirm, cancel with reason, update address → new
  Address row + rescoring, live address-quality hints). Customer page `/v/[token]` in the web app
  (mobile-first).

**Verified on 2026-12-17:** `docker compose up --build` (now with Mailpit) all healthy; seeded,
`sim setup`, `sim send -n 40`: 40 created, every order scored and run through the default rules
(19 approved, 19 awaiting the customer, 2 held), 19 WhatsApp messages in the outbox. Opened a
verification link at mobile size, fixed the address with live hints and confirmed it.
`pnpm lint`, `pnpm typecheck`, `pnpm test` (140 TS tests + 22 pytest) pass.

### Phase 1: Data model, auth and tenancy (2026-12-05)

- **Prisma 7.10.1** in `apps/api` (`prisma.config.ts`, `@prisma/adapter-pg`, client generated to
  `src/generated`). 15 tables: brands, users, sessions, api_keys, stores, customers, addresses,
  orders, order_items, risk_assessments, rules, order_actions, verifications, order_events,
  outcomes. Two migrations: `init` (generated) and `integrity_constraints` (hand-written CHECKs for
  score 0–100, non-negative money, positive quantity, PIN code and E.164 formats, lowercase email;
  trigger making `order_events` append-only).
- **Tenant isolation:** `AsyncLocalStorage` tenant context + Prisma client extension
  (`TENANT_PRISMA`) that ANDs `brandId` into every where, stamps it on every create, forbids
  moving rows between brands, refuses raw SQL and unknown operations, and throws with no context.
  `TenantContextInterceptor` sets the context from the authenticated principal. Composite
  `(parentId, brandId)` foreign keys make cross-brand references impossible even for the unscoped
  client.
- **Auth:** `POST /auth/signup` (creates Brand + OWNER), `/auth/login`, `/auth/refresh`,
  `/auth/logout`, `GET /auth/me`. argon2id passwords; 15-min HS256 access JWT in an httpOnly
  `SameSite=Lax` cookie; opaque 30-day refresh token in an httpOnly `SameSite=Strict` cookie scoped
  to `/auth`, stored as SHA-256, rotated on every use with reuse detection (replay revokes the
  family). Login runs a dummy argon2 verify for unknown emails so timing does not reveal accounts.
- **API keys:** `GET/POST /api-keys`, `DELETE /api-keys/:id`. Format `osk_<12 hex>_<256-bit>`,
  shown once, stored as SHA-256, `lastUsedAt` tracked (1-minute resolution), revocable.
  `@ApiKeyAuth()` guard (`Authorization: Bearer` or `X-API-Key`); first machine endpoint
  `GET /integrations/whoami`.
- **Roles:** global `AuthGuard` (routes are user-only unless `@Public()`/`@ApiKeyAuth()`, so a
  missing decorator fails closed) + `RolesGuard` for `@Roles(...)`; VIEWER can list keys, only
  OWNER/ADMIN can create/revoke; API keys never satisfy a role.
- **Seed:** `pnpm db:seed` upserts "Demo Brand (synthetic)" + OWNER from `SEED_OWNER_*`
  (dev-only values in `.env.example`); refuses to run with `NODE_ENV=production`.
- Minimal `/login` page in `apps/web` (sign in, shows the session, sign out; tries the refresh
  cookie on load) for testing the auth flow in a browser. The real dashboard UI is Phase 7.
- Health DB probe now uses Prisma; compose runs `prisma migrate deploy` before starting the api;
  shared package gained auth/API-key zod schemas.
- **Tests:** api has 59 Vitest tests, including 16 DB-backed tenant-isolation tests (every model;
  findUnique by id and by other unique keys, OR/explicit-brandId widening, includes, aggregate,
  groupBy, update/delete/upsert, creates for another brand, raw SQL, composite-FK rejection,
  append-only trigger, CHECKs, concurrent contexts) and HTTP e2e tests for auth, API keys, roles
  and cross-tenant access. They run against an auto-created `ordershield_test` database.

**Verified on 2026-12-05:** both migrations applied to the dev database; `pnpm db:seed` ran twice
(idempotent). `docker compose up --build` brought all six containers to `healthy` (the api applies
migrations on start). Against the containerized api: login as the seeded owner, `/auth/me`, create
an API key, `/integrations/whoami` with it, revoke it (then 401), refresh, logout (then 401) all
behaved as expected. `pnpm lint`, `pnpm typecheck`, `pnpm test` (76 TS tests + 2 pytest) and
`pnpm format:check` pass.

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

**Phase 10, part 2: Go live**: push to GitHub and get CI green, deploy to a server, test Razorpay in
test mode, fill the demo and schedule the simulator, record a short demo video.

## Known issues

- If Redis loses its data after a customer was messaged, that order's reminders and expiry are lost and it
  waits until someone acts. The free demo is affected: its Redis starts empty each time it wakes.
- Live updates are polling (8 to 30 seconds), not a push connection.
- The messages sent to customers are still English only; just the page behind the link has Hindi. The
  Hindi text has not been reviewed by a professional translator.

- `lib/score-demo.fixture.json` is a recording: nothing fails if the risk service's points change.

- One Docker image is built for all Node apps (includes every app's build output); fine for local
  dev, to be split into slim per-app images in Phase 10.
- Containers run built output, so there is no hot reload inside Docker; use `pnpm dev` with
  `pnpm infra:up` for that.
- Local Python on the dev machine is 3.14 while the Docker image (the target) is 3.12;
  `requires-python >= 3.12` and ruff/mypy target 3.12.

- Integration tests need Postgres running (`pnpm infra:up`); `pnpm test` fails fast with a clear
  message otherwise.
- Access-token role/brand claims can be up to 15 minutes stale after a role change (refresh
  re-reads the user). Acceptable now; revisit if user management lands.
- `ApiKey.createdById`, `OrderAction.ruleId` and `Verification.actionId` are plain (non-composite)
  FKs because they are nullable with `SET NULL`; only server code sets them, from the current tenant.
- Postgres row-level security is not enabled yet (see decisions log).
- Real WhatsApp sending needs Twilio (or Meta) credentials and, outside the sandbox, approved
  templates; dev uses the `log` provider (dashboard outbox).
- The default rule thresholds and risk weights are starting assumptions, not fitted to data.
- Razorpay has only been exercised through unit tests (signature maths) and the mock provider;
  a run against Razorpay test mode needs test keys (`PAYMENT_PROVIDER=razorpay`, `RAZORPAY_*`).
- A payment that fails at the provider after the link expired is recorded but cannot be retried.
- Analytics aggregate a window of orders in memory; fine per brand today, move to SQL rollups if
  volumes grow.
- The dashboard is client-rendered behind a cookie check; there is no server-side route guard
  (the API enforces auth on every call, so pages only ever show an error, never data).
- Selection bias in model training: only shipped orders get outcomes, and the rules hold the
  riskiest ones (fake phones, prior RTO), so those signals barely vary in the training data and
  the model gives them little weight. The rules keep handling them; a real deployment would ship a
  small random share of held orders (or use courier data) to learn from.
- `sim respond` reads the newest 200 messages, so run it at least once per ~400 simulated orders.

## Decisions log

| Date       | Decision                                                                      | Why                                                                                                                      |
| ---------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| 2026-12-05 | TypeScript pinned to 6.0.x (not 7)                                            | typescript-eslint 8.x supports `<6.1`.                                                                                   |
| 2026-12-05 | ESLint pinned to 9.x (not 10)                                                 | eslint-config-next's react/import/jsx-a11y plugins do not support ESLint 10 yet.                                         |
| 2026-12-05 | Vitest for all TS tests (NestJS via `unplugin-swc`)                           | One test runner across the monorepo; SWC emits the decorator metadata Nest DI needs.                                     |
| 2026-12-05 | Prisma deferred to Phase 1; Phase 0 api health uses `pg` + `ioredis` directly | Phase 0 has no data model; Prisma 7 setup belongs with the schema work.                                                  |
| 2026-12-05 | Node packages compile to CommonJS (`module: NodeNext`)                        | Simplest interop for NestJS and for Next consuming `@ordershield/shared`.                                                |
| 2026-12-05 | Worker exposes health via a plain `node:http` server                          | It is a standalone Nest context with no HTTP layer; keeps it lightweight.                                                |
| 2026-12-05 | Simulator is behind a compose `tools` profile                                 | It is a one-shot CLI, not a long-running service; `docker compose up` would otherwise show it as exited.                 |
| 2026-12-05 | Python scripts run through `services/risk/scripts/py.mjs`                     | Lets turbo run ruff/mypy/pytest from the venv identically on Windows and Unix.                                           |
| 2026-12-05 | Starlette test client uses `httpx2`                                           | Starlette deprecated `httpx` for its TestClient.                                                                         |
| 2026-12-05 | Prisma 7.10.1 (stable) rather than 8.0 RC                                     | 8.0 is still a release candidate on npm.                                                                                 |
| 2026-12-05 | `brandId` on every tenant table, including children                           | Uniform central scoping; ready for RLS later without reshaping tables.                                                   |
| 2026-12-05 | Composite `(parentId, brandId)` FKs on child tables                           | The database itself rejects cross-brand references, so nested includes/creates cannot leak.                              |
| 2026-12-05 | Tenant scoping via AsyncLocalStorage + Prisma extension; fails closed         | Isolation is enforced centrally, not remembered per query; no context means an error, not unscoped data.                 |
| 2026-12-05 | Postgres RLS deferred to Phase 9                                              | With Prisma it needs every query wrapped in a transaction that sets the tenant; extension + composite FKs cover Phase 1. |
| 2026-12-05 | Money as integer paise; IDs UUIDv7                                            | No float rounding; time-ordered IDs keep index inserts local and are safe to expose.                                     |
| 2026-12-05 | User belongs to one brand (no Membership table); email globally unique        | Matches the Phase 1 brief; login needs only email + password.                                                            |
| 2026-12-05 | Access JWT (15 min) + opaque rotating refresh token in a Session table        | Short-lived stateless auth with server-side revocation and reuse detection.                                              |
| 2026-12-05 | SHA-256 for API keys/refresh tokens, argon2id for passwords                   | High-entropy secrets need no slow hash and get an indexed lookup; passwords do.                                          |
| 2026-12-05 | Store webhook secret encrypted, not hashed                                    | It must be readable to verify HMAC signatures.                                                                           |
| 2026-12-05 | `OrderEvent.type` is a string, append-only via trigger                        | New event kinds need no migration; history cannot be rewritten.                                                          |
| 2026-12-05 | Order status (pre-ship flow) separate from Outcome (delivered/RTO/cancelled)  | Keeps OrderShield's workflow state apart from the final result used for analytics/ML.                                    |
| 2026-12-05 | Routes require a user session unless decorated                                | A forgotten decorator fails closed.                                                                                      |
| 2026-12-05 | `jose` for JWTs instead of `@nestjs/jwt`                                      | Small, standards-focused, no Nest-version peer coupling.                                                                 |
| 2026-12-05 | api integration tests use a real Postgres (`ordershield_test`)                | Tenant-isolation guarantees are only meaningful when proven against the database.                                        |
| 2026-12-17 | Prisma schema/client/tenancy moved to `packages/db`                           | The worker needs the same client and the same central tenant scoping; one source of truth.                               |
| 2026-12-17 | Webhooks need API key + per-store HMAC signature with timestamp               | Key says which brand; signature proves which store, body integrity and freshness (replay window 5 min).                  |
| 2026-12-17 | Verification token = HMAC(secret, verificationId); DB stores SHA-256          | Reminders can rebuild the link; a DB leak alone does not yield working links.                                            |
| 2026-12-17 | Rules run once (first scoring); rescoring only refreshes risk                 | Avoids verification loops after an address fix.                                                                          |
| 2026-12-17 | Address update by the customer counts as confirmation                         | One step for the customer; the old Address row stays for history.                                                        |
| 2026-12-17 | ...unless a pay-online offer is open                                          | Otherwise fixing the address would silently throw away the prepaid offer.                                                |
| 2026-12-17 | Payments behind a provider interface, mock by default outside production      | Whole flow is demoable and testable without keys; production refuses the mock.                                           |
| 2026-12-17 | Analytics rates are null without a denominator                                | "No data" must not read as 0% (e.g. RTO rate before any outcome).                                                        |
| 2026-12-17 | Savings estimate only with the brand's own RTO cost                           | Never invent metrics; the formula is shown next to the number.                                                           |
| 2026-12-17 | PIN heatmap as a grid of 3-digit PIN regions, grouped by state                | Dependency-free and honest; an India map needs boundary data and adds little at demo volumes.                            |
| 2026-12-17 | Rule editor is JSON validated by the shared zod schema, plus a dry run        | Same validation as the API, full expressiveness; a visual builder can come later.                                        |
| 2026-12-17 | Outcomes only for approved/confirmed orders; corrections allowed and logged   | Couriers report shipped orders; mistakes happen and the timeline keeps both values.                                      |
| 2026-12-17 | Logistic regression first, served from JSON                                   | Strong baseline, explainable coefficients, tiny safe artifact; no ML libraries in the service image.                     |
| 2026-12-17 | Time-based train/test split, compared with the rules score on the same orders | Mirrors production (train on the past, score the future) and gives an honest baseline.                                   |
| 2026-12-17 | Shadow mode by default                                                        | Rule thresholds are on the rules scale; the model earns the decision only after it is compared on real outcomes.         |
| 2026-12-17 | ML dataset on its own synthetic brand                                         | Keeps the training data clean of earlier ad-hoc demo orders; training can be filtered by brand.                          |
| 2026-12-17 | Paid state set idempotently from checkout and webhook                         | Razorpay may deliver the webhook before, after or instead of the browser callback.                                       |
| 2026-12-17 | Current risk copied onto `orders` (riskScore/riskBand)                        | Lists and analytics filter by risk without a lateral join on assessments.                                                |
| 2026-12-17 | Messages logged in a table; dev provider sends nothing                        | Audit trail for merchants; the demo works with no provider credentials.                                                  |
| 2026-12-23 | Rate limiter fails open when Redis is down                                    | Refusing every store webhook would lose orders; limits protect against abuse, not outages.                               |
| 2026-12-23 | Webhook waits at most 1 s for the queue                                       | The order is already saved and the sweeper re-queues it; a late add is harmless (same job id).                           |
| 2026-12-23 | Monitoring behind a compose profile                                           | Everyday development does not need two more containers.                                                                  |
| 2026-12-23 | Row-level security still deferred                                             | The Prisma extension and composite FKs are tested; RLS needs a transaction per query.                                    |
| 2026-12-23 | Concurrent 401s share one session refresh (in-flight promise + Web Lock)      | Refresh tokens are single use and reuse revokes the session, so tabs and parallel requests must not race.                |
| 2026-12-23 | India shown as a tile map, not outlines                                       | Small states and union territories stay readable, and there is no boundary file to license.                              |
| 2026-12-23 | Charts and animation without a library                                        | They are few and specific; plain SVG and CSS keep the bundle small and follow the theme tokens.                          |
| 2026-12-23 | Illustration drawn in code instead of photos                                  | Stays sharp, follows the theme, has no licence to track and needs no image downloads.                                    |
| 2026-12-27 | Pending verifications act as the outbox                                       | No extra table: the row already says a message is owed, and fixed job ids make queueing it again safe.                   |

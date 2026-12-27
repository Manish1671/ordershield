# OrderShield

**[Open the live demo](https://ordershield-pi.vercel.app)**: view-only, synthetic data. It runs on free plans, so the first
visit after a quiet spell can take a minute or two to wake the server.

**Helps Indian online stores ship fewer cash-on-delivery orders that come straight back.**

When a customer refuses a cash-on-delivery (COD) order, the store pays for shipping both ways and earns
nothing. OrderShield sits between "order placed" and "order shipped": it scores each order's risk,
applies the store's own rules, and asks risky customers to confirm, complete their address or pay
online first.

![Dashboard overview with synthetic demo data](docs/images/overview.jpg)

| Decide on held orders from the keyboard                      | What the customer sees, in English or Hindi                            |
| ------------------------------------------------------------ | ---------------------------------------------------------------------- |
| ![Orders list with a quick view](docs/images/quick-view.jpg) | ![Confirmed order on a phone, in Hindi](docs/images/customer-page.jpg) |

Every order has its own road, and the parcel stands where the order is. This one is held at the barrier
until someone decides:

![An order held at the decision barrier](docs/images/order-road.jpg)

Rules read as pictures, so a brand can see what will happen to an order:

![Rules shown as "when this, then that" cards](docs/images/rules.jpg)

The home page lets anyone change an order and watch its score. It uses the real rules engine and points
recorded from the risk service:

![Home page with a live risk score demo](docs/images/landing.jpg)

The whole app turns to night in dark mode:

![Overview in dark mode](docs/images/overview-dark.jpg)

On the home page, one parcel is followed from checkout to the door as you scroll:

![A parcel being scored, with its reasons](docs/images/journey.jpg)

> All data shown is **synthetic**, created by the included simulator. OrderShield has not run on a real
> store yet.

## How it works

```mermaid
flowchart LR
  Store[Online store] -- signed webhook --> API[API<br/>NestJS]
  API --> PG[(PostgreSQL)]
  API -- job --> Q[(Redis / BullMQ)]
  Q --> W[Worker<br/>NestJS]
  W -- features --> R[Risk service<br/>FastAPI]
  W --> PG
  W -- link --> C[Customer page]
  C -- confirm, fix, pay, cancel --> API
  M[Merchant dashboard<br/>Next.js] --> API
```

1. A store sends each order to a signed webhook. It is stored once, however often it is redelivered.
2. A worker scores it from 0 to 100 with readable reasons ("first order", "no house number").
3. The brand's rules decide: approve, ask the customer, hold or cancel.
4. The customer answers through a private link. No login needed.
5. Delivery results feed the statistics and train a return-prediction model.

## Engineering highlights

- **Tenant isolation is enforced centrally.** A Prisma extension scopes every query to the current brand
  and refuses to run without one; composite foreign keys make cross-brand references impossible in the
  database itself.
- **Webhooks are safe to retry.** HMAC signatures over the raw body, a replay window, and a unique index
  that settles concurrent duplicates.
- **Orders survive outages.** With Redis stopped, orders are still accepted, and they are scored when it
  returns.
- **The model has to earn its place.** It runs in shadow mode next to the rules. On 926 held-out synthetic
  orders, the riskiest 20% by model contained 56% of returns, against 36% for the rules. That shows the
  pipeline works; it says nothing about real-world accuracy.
- **Measured, then optimised.** Profiling found duplicated queries in the worker; removing them raised
  end-to-end throughput from 41 to 49 orders/s on a laptop. See [docs/performance.md](docs/performance.md).
- **Observable.** Structured logs with request ids, Prometheus metrics and a Grafana dashboard.
- **A dashboard built for daily use.** A flow chart of every order, a tile map of India, live updates,
  a command palette (Ctrl K) and keyboard review. The charts are hand-written SVG with table views.
- **Tested.** Over 200 automated tests, with integration tests running against real PostgreSQL and Redis.

More in [docs/architecture.md](docs/architecture.md).

## Run it

You need Docker, Node 24+ and pnpm 11.

```bash
cp .env.example .env
pnpm install
docker compose up -d --build --wait
pnpm db:seed
```

Open <http://localhost:3000> and sign in with `SEED_OWNER_EMAIL` and `SEED_OWNER_PASSWORD` from `.env`.
Then create some activity:

```bash
docker compose run --rm simulator setup            # once: a synthetic store and API key
docker compose run --rm simulator send -n 40       # orders arrive
docker compose run --rm simulator respond          # customers answer their links
docker compose run --rm simulator outcomes         # the courier reports back
```

For Grafana on <http://localhost:3001>, add `--profile monitoring` to `docker compose up`.

**Develop:** `pnpm infra:up && pnpm db:migrate && pnpm dev`. **Check:** `pnpm lint`, `pnpm typecheck`,
`pnpm test` (needs `pnpm setup:py` once, and the infrastructure running).

## Repository

| Path              | What                                                 |
| ----------------- | ---------------------------------------------------- |
| `apps/api`        | REST API: auth, webhooks, rules, payments, analytics |
| `apps/worker`     | Scoring pipeline, customer messages, reminders       |
| `apps/web`        | Home page, merchant dashboard and customer page      |
| `apps/simulator`  | Synthetic orders, customers, courier and load test   |
| `services/risk`   | Python risk scoring, address checks, model training  |
| `packages/db`     | Prisma schema, migrations and tenant scoping         |
| `packages/shared` | Types, validation schemas and the rules evaluator    |

## Status and limits

- Not used by a real store yet. Risk weights and rule thresholds are starting assumptions.
- WhatsApp and SMS messages are recorded, not sent, unless Twilio credentials are configured.
- The Razorpay integration is unit-tested; it has not been run against Razorpay's test mode yet.
- Two ways to deploy: [one server](docs/deployment.md), or [free plans](docs/free-hosting.md) for the demo.

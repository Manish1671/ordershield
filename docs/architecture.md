# Architecture

## Life of an order

```mermaid
sequenceDiagram
  participant S as Store
  participant A as API
  participant D as PostgreSQL
  participant Q as Redis queue
  participant W as Worker
  participant R as Risk service
  participant C as Customer
  S->>A: POST /webhooks/orders (API key + HMAC)
  A->>D: customer, address, order, event (one transaction)
  A->>Q: score-order
  A-->>S: 201 created, or 200 if already known
  Q->>W: score-order
  W->>D: customer, PIN code and brand history
  W->>R: POST /v1/score
  R-->>W: score, reasons, model probability
  W->>D: assessment, rule actions, new status
  W->>C: private link, if the rules ask for it
  C->>A: confirm / fix address / pay / cancel
  A->>D: status and event
```

## Decisions worth explaining

### Tenant isolation

Every tenant-owned table has a `brandId`. A Prisma client extension adds it to every query from an
`AsyncLocalStorage` context, rejects raw SQL and unknown operations, and throws when there is no context.
A forgotten filter is therefore an error, not a leak. Composite `(parentId, brandId)` foreign keys back
this up in the database.

_Trade-off:_ PostgreSQL row-level security would add a second layer, but with Prisma it needs every query
wrapped in a transaction. It is deferred.

### Idempotent ingestion

Stores redeliver webhooks. The unique index on `(storeId, externalId)` decides which concurrent delivery
wins, and the others receive the existing order. The first scoring job has a fixed id, so a retry cannot
queue it twice.

### When Redis is down

The order is saved before anything is queued. The API waits at most one second for the queue and then
answers the store. The job goes through when Redis returns, and a sweeper re-queues any order left
unscored for two minutes. The rate limiter lets requests through while Redis is down: losing orders would
be worse.

### No order waits on a message that was never sent

PostgreSQL and Redis cannot commit together, so a crash between them could leave an order waiting on a
customer nobody contacted. The verification is therefore saved in the same transaction as the order's new
status and doubles as an outbox: while it is `PENDING`, the sweeper checks each minute that its message is
queued, and queues it again if it was lost. Fixed job ids keep that from adding a second message.

_Trade-off:_ sending is at least once. A crash after the provider accepts a message but before it is
recorded sends it again. Jobs already delayed in Redis (reminders, expiry) still depend on Redis keeping
its data.

### Rules first, model in shadow

The rule-based score is explainable and works for a new brand with no history. The logistic regression is
trained on past outcomes, split by time so it is tested on newer orders than it learned from, and stored
as reviewable JSON. Its prediction is recorded with each order but changes nothing until it has been
compared on real outcomes.

_Known bias:_ only shipped orders get an outcome, so the model learns little about orders the rules hold.

### Customer links

The token is an HMAC of the verification id, and the database stores only its hash. Reminders can rebuild
the link, while a database leak alone does not reveal working links.

## Next steps

- Row-level security as a second isolation layer.
- SQL rollups for analytics, which currently aggregate a window of orders in memory.
- Smaller per-app Docker images; today one image contains every Node app.

The full decision log is in [PROGRESS.md](../PROGRESS.md).

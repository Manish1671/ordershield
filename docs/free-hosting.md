# Free hosting for the public demo

The demo runs on three free plans. [deployment.md](deployment.md) describes the full stack on one
server, which is what a real brand would use.

| Part                                 | Host   | Free plan to know about                                     |
| ------------------------------------ | ------ | ----------------------------------------------------------- |
| Web app                              | Vercel | Personal, non-commercial use                                |
| API, worker, risk service, job queue | Render | 512 MB, 0.1 CPU, sleeps after 15 minutes without visitors   |
| PostgreSQL                           | Neon   | 1 GB, sleeps when idle and wakes by itself, does not expire |

Render allows one small free service, so `docker/backend.Dockerfile` runs the three backend programs
and Redis in one container. The browser reaches the API through the web app (`/backend/...`), because login
cookies must come from the site the visitor is on.

## Set up

1. **Neon:** create a project in Singapore and copy the **direct** connection string (turn
   "connection pooling" off: migrations need a direct connection).
2. **Render:** New > Blueprint, and pick this repository. `render.yaml` describes everything. Enter the
   Neon string as `DATABASE_URL`. For `WEB_ORIGIN`, enter the address the web app will have, such as
   `https://ordershield.vercel.app`; correct it later if Vercel gives you another one. Render generates
   the other secrets.
3. **Vercel:** import this repository with the root directory `apps/web`, and set `API_PROXY_TARGET` to
   the Render address, such as `https://ordershield-api.onrender.com`. `apps/web/vercel.json` has the
   rest.

The first start creates the tables, the demo brand and 600 synthetic orders. That takes a while on a
tenth of a CPU. Later starts add only the orders missing since the last visit.

## Limits

- The queue lives in the container's memory, so waiting jobs are lost when the server sleeps. The worker
  re-queues unscored orders by itself; unsent messages and reminders are not recovered. Set `REDIS_URL`
  to use a separate Redis instead.
- The first visitor after a quiet spell waits for the server to wake. The home page wakes it while they
  read, and the demo button says what is happening.
- Payments are practice payments (`ALLOW_MOCK_PAYMENTS`). Never use this setup for real orders.

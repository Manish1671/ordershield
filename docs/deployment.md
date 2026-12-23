# Deployment

`docker-compose.prod.yml` runs the whole stack on one server, for example an EC2 instance. Caddy is the
only public service and handles HTTPS certificates. PostgreSQL, Redis, the worker and the risk service
are reachable only inside the Docker network.

## Before you start

- A Linux server with Docker, and ports 80 and 443 open. Building the images there needs about 4 GB of
  memory.
- Two DNS records pointing at it, such as `ordershield.example.com` and `api.ordershield.example.com`.
  They must share a parent domain, or the browser will not send the login cookies.
- Razorpay **test-mode** keys. Production mode refuses the mock payment provider.

## Configure

Create `.env.production` on the server. It is gitignored; never commit it.

```bash
APP_DOMAIN=ordershield.example.com
API_DOMAIN=api.ordershield.example.com
POSTGRES_PASSWORD=      # openssl rand -hex 24
JWT_ACCESS_SECRET=      # openssl rand -base64 48
LINK_SIGNING_SECRET=    # openssl rand -base64 48
DATA_ENCRYPTION_KEY=    # openssl rand -base64 32
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=
```

Keep `DATA_ENCRYPTION_KEY` somewhere safe: without it, stored webhook secrets cannot be read. Use a hex
database password, because it becomes part of a URL.

## Start or update

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml up -d --build --wait
```

The API applies pending migrations when it starts. Point the Razorpay webhook at
`https://<API_DOMAIN>/webhooks/razorpay`.

## Back up

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml exec -T postgres \
  pg_dump -U ordershield -Fc ordershield > ordershield-$(date +%F).dump
```

## Limits

One server means a short interruption on each update and no failover. Messages are recorded in the
dashboard outbox and not sent.

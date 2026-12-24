# The whole backend in one container, for a free host that allows a single small service:
# api + worker + risk service + job queue. Used by render.yaml; see docs/free-hosting.md.
FROM node:24-trixie-slim AS build
ENV TURBO_TELEMETRY_DISABLED=1
RUN apt-get update && apt-get install -y --no-install-recommends openssl python3 python3-venv redis-server \
    && rm -rf /var/lib/apt/lists/* \
    && npm install --global pnpm@11.25.0
WORKDIR /repo

COPY services/risk/pyproject.toml services/risk/
COPY services/risk/src services/risk/src
RUN python3 -m venv /venv && /venv/bin/pip install --no-cache-dir ./services/risk

COPY . .
RUN pnpm install --frozen-lockfile \
      --filter "@ordershield/api..." --filter "@ordershield/worker..." \
      --filter "@ordershield/simulator..." --filter ordershield \
    && pnpm turbo run build --filter=@ordershield/api --filter=@ordershield/worker \
      --filter=@ordershield/simulator \
    && rm -rf /root/.local/share/pnpm/store /root/.cache

FROM build
ENV NODE_ENV=production PYTHONDONTWRITEBYTECODE=1
USER node
CMD ["bash", "docker/backend-start.sh"]

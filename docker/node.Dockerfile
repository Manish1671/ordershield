# One image for every Node app in the monorepo (api, worker, web, simulator).
# docker-compose picks the app to run via `command`. Phase 10 will split this
# into slim per-app production images (turbo prune + standalone Next output).
FROM node:24-alpine AS base
ENV NEXT_TELEMETRY_DISABLED=1 \
    TURBO_TELEMETRY_DISABLED=1
# openssl: required by the Prisma schema engine for `prisma migrate deploy` on Alpine.
RUN apk add --no-cache openssl \
    && npm install --global pnpm@11.25.0
WORKDIR /repo

# Fetch dependencies from the lockfile alone so this layer caches across code changes.
FROM base AS deps
COPY pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm fetch

FROM deps AS build
COPY . .
RUN pnpm install --offline --frozen-lockfile
RUN pnpm turbo run build --filter="./apps/*" --filter="./packages/*"

FROM build AS runtime
ENV NODE_ENV=production
USER node

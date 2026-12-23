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
# The store is a cache mount, so an interrupted download resumes instead of starting over.
RUN --mount=type=cache,id=pnpm-store,target=/pnpm-store \
    pnpm fetch --store-dir=/pnpm-store

FROM deps AS build
COPY . .
RUN --mount=type=cache,id=pnpm-store,target=/pnpm-store \
    pnpm install --offline --frozen-lockfile --store-dir=/pnpm-store
# Next.js inlines NEXT_PUBLIC_* at build time, so a deployment sets the public API address here.
ARG NEXT_PUBLIC_API_URL=http://localhost:4000
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
# "true" shows the "See the live demo" buttons (needs DEMO_VIEWER_EMAIL on the API).
ARG NEXT_PUBLIC_DEMO=false
ENV NEXT_PUBLIC_DEMO=$NEXT_PUBLIC_DEMO
RUN pnpm turbo run build --filter="./apps/*" --filter="./packages/*"

FROM build AS runtime
# The simulator keeps its store credentials here, on a volume.
RUN mkdir -p /repo/.sim && chown node:node /repo/.sim
ENV NODE_ENV=production
USER node

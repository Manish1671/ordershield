#!/usr/bin/env bash
# Starts the API, the worker and the risk service together. If one stops, the container stops, so the
# host restarts all of them.
set -euo pipefail

export API_PORT="${PORT:-4000}"
export PUBLIC_WEB_URL="${PUBLIC_WEB_URL:-$WEB_ORIGIN}"
export RISK_SERVICE_URL=http://127.0.0.1:8000
export RISK_MODEL_MODE="${RISK_MODEL_MODE:-shadow}"
export RISK_MODEL_PATH=/repo/services/risk/models/rto-model.json
# Three programs share 512 MB.
export NODE_OPTIONS="--max-old-space-size=112"

if ! node packages/db/dist/pending-migrations.js; then
  (cd packages/db && NODE_OPTIONS="" ./node_modules/.bin/prisma migrate deploy)
fi

trap 'kill $(jobs -p) 2>/dev/null || true' EXIT TERM INT
node apps/api/dist/main.js &
api=$!
/venv/bin/python -m ordershield_risk &
risk=$!
node apps/worker/dist/main.js &
worker=$!

if [ -n "${DEMO_VIEWER_EMAIL:-}" ]; then
  (
    until node -e 'fetch(`http://127.0.0.1:${process.env.API_PORT}/health`).then(r=>process.exit(r.ok?0:1),()=>process.exit(1))'; do
      sleep 5
    done
    node apps/api/dist/demo/fill.js || true
  ) &
fi

wait -n "$api" "$risk" "$worker"
exit 1

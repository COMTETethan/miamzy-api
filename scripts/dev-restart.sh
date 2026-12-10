#!/usr/bin/env bash
# Redémarre l'API de dev en arrière-plan (logs dans $API_LOG, PID dans .dev-api.pid).
# Usage : LOG_LEVEL=debug scripts/dev-restart.sh
cd "$(dirname "$0")/.."
PIDFILE=.dev-api.pid
if [[ -f $PIDFILE ]]; then kill "$(cat "$PIDFILE")" 2>/dev/null; sleep 1; fi
nohup node --import tsx src/server.ts > "${API_LOG:-/tmp/miamzy-api.log}" 2>&1 &
echo $! > "$PIDFILE"
for _ in $(seq 1 40); do curl -sf localhost:3000/health > /dev/null && echo "API prête (PID $(cat "$PIDFILE"))" && exit 0; sleep 0.25; done
echo "API non démarrée"; exit 1

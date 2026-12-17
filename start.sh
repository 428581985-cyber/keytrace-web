#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

STANDALONE=false
for arg in "$@"; do
  case "$arg" in
    --standalone)
      STANDALONE=true
      ;;
    --help|-h)
      cat <<'EOF'
Usage: ./start.sh [--standalone]

Starts the self-contained KeyTrace Web server on http://localhost:18300
using local SQLite storage in ./data (override with SERVER_PORT).

Options:
  --standalone   Disable KeyTrace directory detection (KEYTRACE_ENABLED=false).
EOF
      exit 0
      ;;
  esac
done

if ! command -v node >/dev/null 2>&1; then
  echo "Error: Node.js (>= 22.5, recommended 24+ / 26 LTS) is required." >&2
  echo "Install from https://nodejs.org/ or your system package manager." >&2
  exit 1
fi

NODE_OK="$(node -e 'const [maj,min]=process.versions.node.split(".").map(Number); process.stdout.write((maj>22||(maj===22&&min>=5))?"1":"0")')"
if [ "$NODE_OK" != "1" ]; then
  echo "Error: Node.js $(node -v) is too old. Node >= 22.5 is required for built-in node:sqlite." >&2
  exit 1
fi

ENTRY=""
if [ -f "$ROOT_DIR/root/index.js" ]; then
  ENTRY="$ROOT_DIR/root/index.js"
elif [ -f "$ROOT_DIR/web/index.js" ]; then
  ENTRY="$ROOT_DIR/web/index.js"
else
  echo "Error: Server bundle not found (expected ./root/index.js or ./web/index.js)." >&2
  echo "If running from source, build first: npm install && npm run compile && npm run build" >&2
  exit 1
fi

mkdir -p "$ROOT_DIR/data"

export NODE_ENV="${NODE_ENV:-production}"
export SERVER_PORT="${SERVER_PORT:-18300}"
export SERVER_PORT_WS="${SERVER_PORT_WS:-18301}"
export APP_URL="${APP_URL:-http://localhost:${SERVER_PORT}/}"
export COOKIE_SECURE="${COOKIE_SECURE:-false}"
export COOKIE_DOMAIN="${COOKIE_DOMAIN:-localhost}"
export DATABASE_CLIENT="${DATABASE_CLIENT:-sqlite}"
export DATABASE_FILENAME="${DATABASE_FILENAME:-$ROOT_DIR/data/keybr.sqlite}"
export DATA_DIR="${DATA_DIR:-$ROOT_DIR/data}"
export MAIL_DOMAIN="${MAIL_DOMAIN:-localhost}"
export MAIL_KEY="${MAIL_KEY:-dummy}"

if [ "$STANDALONE" = "true" ]; then
  export KEYTRACE_ENABLED="false"
fi

echo "Starting KeyTrace Web at $APP_URL (DATA_DIR=$DATA_DIR)"
exec node --experimental-sqlite "$ENTRY"

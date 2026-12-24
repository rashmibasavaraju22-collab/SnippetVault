#!/usr/bin/env bash
# One-step setup and run for macOS/Linux: ./start.sh
set -e
cd "$(dirname "$0")"
PORT="${PORT:-4000}"

if ! command -v node >/dev/null 2>&1 || ! node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=5)?0:1)'; then
  echo "SnippetVault needs Node.js 22.5 or newer. Install it from https://nodejs.org and run this again."
  exit 1
fi

[ -d server/node_modules ] || (echo "Installing server packages..." && cd server && npm install --no-audit --no-fund)
if [ ! -f client/dist/index.html ]; then
  echo "Building the app (first run only)..."
  (cd client && npm install --no-audit --no-fund && npm run build)
fi

echo "Starting SnippetVault on http://localhost:$PORT  (Ctrl+C to stop)"
( sleep 2; (command -v open >/dev/null && open "http://localhost:$PORT") || (command -v xdg-open >/dev/null && xdg-open "http://localhost:$PORT") || true ) >/dev/null 2>&1 &
cd server && PORT="$PORT" exec node src/index.js

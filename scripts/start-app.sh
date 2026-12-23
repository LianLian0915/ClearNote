#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [ ! -f "$ROOT/plugin/ui/board.html" ]; then
  node "$ROOT/scripts/build.mjs"
fi
exec node "$ROOT/src/server/standalone-server.mjs" --open "$@"

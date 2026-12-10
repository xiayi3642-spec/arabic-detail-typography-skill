#!/bin/zsh
set -eu
cd "${0:A:h}"
if command -v node >/dev/null 2>&1; then
  NODE_BIN="$(command -v node)"
elif [[ -x "$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node" ]]; then
  NODE_BIN="$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node"
else
  print '未找到 Node.js，请安装后重新打开。'
  exit 1
fi
export LAYOUT_AI_PORT="${LAYOUT_AI_PORT:-8765}"
exec "$NODE_BIN" scripts/start-layout-server.mjs "$@"

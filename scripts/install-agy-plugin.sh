#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
node "$ROOT/scripts/build.mjs"
node "$ROOT/scripts/validate-plugin.mjs"

if command -v agy >/dev/null 2>&1; then
  echo "Installing ClearNote via agy plugin install..."
  agy plugin validate --strict "$ROOT/plugin"
  agy plugin install "$ROOT/plugin"
  echo "ClearNote 已成功安装到 Antigravity！"
else
  DEST="$HOME/.gemini/config/plugins/clearnote-todo"
  echo "未检测到 agy CLI，正在手动复制到 $DEST ..."
  mkdir -p "$(dirname "$DEST")"
  rm -rf "$DEST"
  cp -R "$ROOT/plugin" "$DEST"
  echo "已安装到 $DEST，重启或刷新 Antigravity 后即可在 Plugins > Installed 中查看。"
fi

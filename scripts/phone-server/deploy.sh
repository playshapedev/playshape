#!/usr/bin/env bash
# Builds a git ref into the phone server's own worktree and restarts it.
#
#   scripts/phone-server/deploy.sh [git-ref]     # default: origin/master
#
# The server runs from ~/.local/share/playshape/app, a separate git worktree of
# this repository, so work in this clone never disturbs the running server.
set -euo pipefail

REPO="$(cd "$(dirname "$0")/../.." && pwd)"
REF="${1:-origin/master}"
APP="$HOME/.local/share/playshape/app"
PNPM=(npx --yes pnpm@10)
PORT="$(sed -n 's/^NITRO_PORT=//p' "$HOME/.config/playshape/server.env" 2>/dev/null || true)"
PORT="${PORT:-3210}"

git -C "$REPO" fetch --quiet origin
if [[ ! -d "$APP/.git" && ! -f "$APP/.git" ]]; then
  git -C "$REPO" worktree add --detach "$APP" "$REF"
else
  git -C "$APP" checkout --quiet --detach "$REF"
fi
echo "Deploying $(git -C "$APP" log -1 --format='%h %s') to $APP"

cd "$APP"
ELECTRON_SKIP_BINARY_DOWNLOAD=1 "${PNPM[@]}" install --frozen-lockfile

# isolated-vm (sandbox for template data migrations) is a native addon whose
# install script is disabled in package.json; fetch or compile it here.
IVM="$(ls -d node_modules/.pnpm/isolated-vm@*/node_modules/isolated-vm | head -n1)"
if [[ ! -e "$IVM/out/isolated_vm.node" ]]; then
  (cd "$IVM" && npm run --silent install)
fi

# Nuxt UI components for the template preview, then the app itself.
"${PNPM[@]}" run build:nuxt-ui
"${PNPM[@]}" run build

systemctl --user restart playshape.service
for _ in $(seq 1 60); do
  if curl -fsS "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1; then
    echo "Playshape is running on http://127.0.0.1:$PORT"
    exit 0
  fi
  sleep 1
done
echo "Server did not become healthy; see: journalctl --user -u playshape -n 50" >&2
exit 1

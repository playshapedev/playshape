#!/usr/bin/env bash
# One-time setup of the Playshape phone server on this machine (Linux, systemd).
#
#   scripts/phone-server/install.sh [git-ref]     # default: origin/master
#
# - Writes ~/.config/playshape/server.env (kept if it already exists)
# - Installs and enables the systemd user unit `playshape`
# - Runs deploy.sh to build and start the given ref
#
# The server listens on 127.0.0.1 only, with the passcode gate on. Afterwards:
#   pnpm set-passcode                 # choose the passcode (prompts, hidden)
#   tailscale serve --bg 3210         # publish it to your tailnet over HTTPS
set -euo pipefail

REPO="$(cd "$(dirname "$0")/../.." && pwd)"
REF="${1:-origin/master}"
CONFIG_DIR="$HOME/.config/playshape"
ENV_FILE="$CONFIG_DIR/server.env"
BASE="$HOME/.local/share/playshape"
UNIT_DIR="$HOME/.config/systemd/user"
PORT="${PLAYSHAPE_PORT:-3210}"

mkdir -p "$CONFIG_DIR" "$BASE/data" "$UNIT_DIR"
chmod 700 "$CONFIG_DIR" "$BASE" "$BASE/data"

if [[ ! -f "$ENV_FILE" ]]; then
  umask 077
  cat > "$ENV_FILE" <<ENV
# Playshape phone server settings (read by the systemd unit and pnpm set-passcode)
NODE_ENV=production
PLAYSHAPE_AUTH=1
PLAYSHAPE_COOKIE_SECURE=1
PLAYSHAPE_USER_DATA=$BASE/data
PLAYSHAPE_MIGRATIONS_PATH=$BASE/app/server/database/migrations
PLAYSHAPE_DEFAULTS_PATH=$BASE/app/server/database/defaults
NITRO_HOST=127.0.0.1
NITRO_PORT=$PORT
ENV
  echo "Wrote $ENV_FILE"
else
  echo "Keeping existing $ENV_FILE"
fi

cp "$REPO/scripts/phone-server/playshape.service" "$UNIT_DIR/playshape.service"
systemctl --user daemon-reload
systemctl --user enable playshape.service >/dev/null
echo "Installed and enabled the playshape user service"

"$REPO/scripts/phone-server/deploy.sh" "$REF"

cat <<NEXT

Next steps:
  1. Set the passcode:      cd $REPO && pnpm set-passcode
  2. Publish to Tailscale:  tailscale serve --bg $PORT
     then open https://<this-machine>.<your-tailnet>.ts.net on your phone.
NEXT

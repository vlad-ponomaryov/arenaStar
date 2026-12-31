#!/usr/bin/env bash
# Installs or updates the Arena server on an Ubuntu 24.04+ VPS (amd64 or arm64). See Server/deploy/README.md.
#   sudo ./install.sh        from the unpacked server package (this file lies next to Arena.Server.dll)
# Safe to run again: config/server.json and logs/ of an installed server are kept. An update waits for running matches
# (up to 3 minutes, DrainSeconds). Nothing is deleted outside /opt/arena/app.
set -euo pipefail

ROOT=/opt/arena
APP=$ROOT/app
CONFIG=$ROOT/config/server.json
UNIT=/etc/systemd/system/arena-server.service
PORT=7777
PACKAGE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)

fail() { echo "INSTALL: FAILED, $1" >&2; exit 1; }

[ "$(id -u)" = 0 ] || fail "run it with sudo"
[ -f "$PACKAGE/Arena.Server.dll" ] && [ -f "$PACKAGE/ArenaContent.bytes" ] || fail "no server package next to install.sh"
[ "$PACKAGE" != "$APP" ] || fail "run it from the unpacked package, not from $APP"

if ! command -v dotnet >/dev/null || ! dotnet --list-runtimes | grep -q '^Microsoft.NETCore.App 10\.'; then
  echo "installing the .NET 10 runtime"
  apt-get update -q
  DEBIAN_FRONTEND=noninteractive apt-get install -y -q dotnet-runtime-10.0
fi
# The package must start before the running server is touched.
dotnet "$PACKAGE/Arena.Server.dll" --version || fail "the package does not start"

id arena >/dev/null 2>&1 || useradd --system --home "$ROOT" --shell /usr/sbin/nologin arena
mkdir -p "$ROOT/config" "$ROOT/logs"
if [ ! -f "$CONFIG" ]; then
  # On the internet: no LAN discovery; results go to a folder that updates do not touch.
  sed -e 's/"LanDiscovery": true/"LanDiscovery": false/' \
      -e "s#\"MatchLogPath\": \"logs/#\"MatchLogPath\": \"$ROOT/logs/#" "$PACKAGE/config/server.json" > "$CONFIG"
fi
dotnet "$PACKAGE/Arena.Server.dll" --print-config --config "$CONFIG" >/dev/null || fail "$CONFIG does not fit this version"

if systemctl is-active --quiet arena-server; then
  echo "stopping the running server: matches in progress play on, up to 3 minutes"
  systemctl stop arena-server
fi
rm -rf "$APP.new"
cp -r "$PACKAGE" "$APP.new"
rm -rf "$APP.old"
[ ! -d "$APP" ] || mv "$APP" "$APP.old"   # the previous version stays for a rollback
mv "$APP.new" "$APP"
chown -R root:root "$APP"
chown -R arena:arena "$ROOT/logs"
install -m 644 "$PACKAGE/arena-server.service" "$UNIT"

if command -v ufw >/dev/null && ufw status | grep -q '^Status: active'; then ufw allow "$PORT/udp"; fi
systemctl daemon-reload
systemctl enable arena-server
systemctl restart arena-server
sleep 2
systemctl is-active --quiet arena-server || { journalctl -u arena-server -n 20 --no-pager; fail "the server stopped at once"; }
dotnet "$APP/Arena.Server.dll" --check "127.0.0.1:$PORT" || fail "the server runs, but no match can be played on it"
echo "INSTALL: OK. Now check it from another machine: UDP $PORT must also be open in the provider's panel."

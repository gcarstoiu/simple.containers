#!/bin/bash
#
# Run the UI tests on each Unraid release, one after the other.
#
#   ./harness/test/run.sh [name-filter]
#
# Environment:
#   TAGS       Unraid releases to test (default "7.2.0 7.3.2 master")
#   CDP_PORT   port for the headless Chrome (default 9223)
#
# Starts a headless Chrome and, per release, the harness (both in Docker, so
# nothing is installed on the host), runs ui.mjs against it, then stops them.
#
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(cd "$HERE/../.." && pwd)"
TAGS="${TAGS:-7.2.0 7.3.2 master}"
CDP_PORT="${CDP_PORT:-9223}"
PORT="${HARNESS_PORT:-8091}"
CHROME=simple-containers-chrome-test

[ -d "$HERE/node_modules" ] || (cd "$HERE" && npm ci --no-audit --no-fund >/dev/null)

cleanup() {
  docker rm -f "$CHROME" "simple-containers-harness-$PORT" >/dev/null 2>&1 || true
}
trap cleanup EXIT
cleanup

docker run -d --rm --name "$CHROME" --network host -e HOME=/tmp \
  --entrypoint chromium-browser zenika/alpine-chrome \
  --headless --disable-gpu --no-sandbox --disable-dev-shm-usage \
  --user-data-dir=/tmp/cdp --hide-scrollbars \
  --remote-debugging-address=0.0.0.0 --remote-debugging-port="$CDP_PORT" \
  about:blank >/dev/null
for _ in $(seq 1 40); do
  curl -sf -o /dev/null "http://localhost:$CDP_PORT/json/version" && break
  sleep 0.25
done

status=0
for tag in $TAGS; do
  [ -d "$REPO/harness/.unraid/$tag" ] || "$REPO/harness/fetch-unraid.sh" "$tag" >/dev/null
  UNRAID_TAG="$tag" "$REPO/harness/serve.sh" "$PORT" >/dev/null 2>&1 &
  for _ in $(seq 1 60); do
    curl -sf -o /dev/null "http://localhost:$PORT/" && break
    sleep 0.5
  done
  echo "Unraid $tag"
  HARNESS_URL="http://localhost:$PORT" CDP_URL="http://localhost:$CDP_PORT" UNRAID_TAG="$tag" \
    node "$HERE/ui.mjs" "${1:-}" || status=1
  docker rm -f "simple-containers-harness-$PORT" >/dev/null 2>&1
  wait 2>/dev/null
  echo
done
exit $status

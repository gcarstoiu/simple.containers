#!/bin/bash
#
# Run the local harness: Unraid's Add/Update Container page with the plugin.
#
#   ./harness/serve.sh [port]           then open http://localhost:<port>/
#
# Environment:
#   UNRAID_TAG         Unraid release to render (default 7.3.2; run
#                      ./harness/fetch-unraid.sh <tag> first)
#   HARNESS_THEME      black (default), white, azure or gray
#   HARNESS_AUTHORING  yes = Unraid's template authoring mode
#   HARNESS_CORES      physical cores to show for CPU pinning (default 8)
#
set -euo pipefail

HARNESS="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(dirname "$HARNESS")"
PORT="${1:-8090}"
TAG="${UNRAID_TAG:-7.3.2}"

# Unraid 7.2 and 7.3 ship PHP 8.3.
PHP_IMAGE="${PHP_IMAGE:-php:8.3-cli-alpine}"

[ -d "$HARNESS/.unraid/$TAG" ] || "$HARNESS/fetch-unraid.sh" "$TAG"
# Copied on every start, so changes to the stub take effect without a fetch.
cp "$HARNESS/stubs/DockerClient.php" "$HARNESS/.unraid/$TAG/emhttp/plugins/dynamix.docker.manager/include/DockerClient.php"
mkdir -p "$HARNESS/state"

echo "simple.containers harness"
echo "  url     http://localhost:$PORT/"
echo "  unraid  $TAG"

tty_flags=()
[ -t 0 ] && [ -t 1 ] && tty_flags=(-it)

exec docker run --rm "${tty_flags[@]}" \
  --name "simple-containers-harness-$PORT" \
  -p "$PORT:$PORT" \
  -v "$REPO:/app" \
  -w /app \
  -e UNRAID_TAG="$TAG" \
  -e HARNESS_THEME="${HARNESS_THEME:-}" \
  -e HARNESS_AUTHORING="${HARNESS_AUTHORING:-}" \
  -e HARNESS_CORES="${HARNESS_CORES:-}" \
  -e SIMPLE_CONTAINERS_DEV_ROOT=/app/harness/fixtures/fs \
  -e PHP_CLI_SERVER_WORKERS=4 \
  -u "$(id -u):$(id -g)" \
  "$PHP_IMAGE" php -d session.save_path=/tmp -S "0.0.0.0:$PORT" /app/harness/router.php

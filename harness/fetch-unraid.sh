#!/bin/bash
#
# Download the Unraid webGUI files the harness renders, for one release tag.
#
#   ./harness/fetch-unraid.sh [tag]        default 7.3.2; also 7.2.0, master
#
# The harness renders Unraid's own Add/Update Container page (CreateDocker.php)
# with its real helpers, so the plugin is tested against the markup and the
# save code each Unraid release actually ships. Only Docker itself is stubbed
# (stubs/DockerClient.php). Files land in harness/.unraid/<tag>/, which git
# ignores.
#
set -euo pipefail

HARNESS="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TAG="${1:-7.3.2}"
DEST="$HARNESS/.unraid/$TAG/emhttp"
RAW="https://raw.githubusercontent.com/unraid/webgui/$TAG/emhttp"

FILES=(
  plugins/dynamix.docker.manager/include/CreateDocker.php
  plugins/dynamix.docker.manager/include/Helpers.php
  plugins/dynamix.docker.manager/default.cfg
  plugins/dynamix.docker.manager/log.htm
  plugins/dynamix.docker.manager/javascript/markdown.js
  plugins/dynamix.docker.manager/sheets/CreateDocker.css
  plugins/dynamix.docker.manager/sheets/AddContainer.css
  plugins/dynamix.vm.manager/javascript/dynamix.vm.manager.js
  plugins/dynamix/default.cfg
  plugins/dynamix/include/Helpers.php
  plugins/dynamix/include/Wrappers.php
  plugins/dynamix/include/Secure.php
  plugins/dynamix/include/Translations.php
  plugins/dynamix/include/Markdown.php
  plugins/dynamix/include/MarkdownExtra.php
  plugins/dynamix/include/MarkdownExtra.inc.php
  plugins/dynamix/include/MarkdownInterface.php
  plugins/dynamix/include/DefaultPageLayout/evalContent.php
  plugins/dynamix/include/DefaultPageLayout/BodyInlineJS.php
  plugins/dynamix/javascript/dynamix.js
  plugins/dynamix/javascript/translate.en_US.js
  plugins/dynamix/javascript/jquery.switchbutton.js
  plugins/dynamix/javascript/jquery.filetree.js
  plugins/dynamix/styles/default-color-palette.css
  plugins/dynamix/styles/default-base.css
  plugins/dynamix/styles/default-dynamix.css
  plugins/dynamix/styles/default-cases.css
  plugins/dynamix/styles/jquery.ui.css
  plugins/dynamix/styles/jquery.switchbutton.css
  plugins/dynamix/styles/jquery.filetree.css
  plugins/dynamix/styles/jquery.sweetalert.css
  plugins/dynamix/styles/themes/black.css
  plugins/dynamix/styles/themes/white.css
  plugins/dynamix/styles/themes/azure.css
  plugins/dynamix/styles/themes/gray.css
  languages/en_US/helptext.txt
)

echo "fetching Unraid $TAG into $DEST"
missing=0
for f in "${FILES[@]}"; do
  mkdir -p "$DEST/$(dirname "$f")"
  if curl -sf -o "$DEST/$f" "$RAW/$f"; then
    printf '  ok       %s\n' "$f"
  else
    printf '  missing  %s\n' "$f"
    rm -f "$DEST/$f"
    missing=$((missing + 1))
  fi
done

# On a server /usr/local/emhttp/webGui is a symlink to plugins/dynamix.
ln -sfn plugins/dynamix "$DEST/webGui"

# Docker itself is the one thing stubbed: fixture containers, networks, CPUs.
cp "$HARNESS/stubs/DockerClient.php" "$DEST/plugins/dynamix.docker.manager/include/DockerClient.php"

# CreateDocker.php reads state/var.ini relative to the document root.
mkdir -p "$DEST/state"
printf 'NAME="Tower"\ncsrf_token="harness-csrf-token"\n' > "$DEST/state/var.ini"

echo "done ($missing missing)"

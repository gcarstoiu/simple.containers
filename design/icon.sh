#!/bin/bash
# Render the plugin icon from design/icon.svg (needs rsvg-convert).
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
rsvg-convert -w 128 -h 128 "$HERE/icon.svg" -o "$HERE/../src/usr/local/emhttp/plugins/simple.containers/images/icon.png"

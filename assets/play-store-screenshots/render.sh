#!/bin/sh
# Renders the Play Store screenshots with headless Chrome:
#   raw/N.png        -> out/N.png         (phone, 1080 x 1920)
#   raw-tablet/N.png -> out-tablet/N.png  (tablet, 2560 x 1440)
set -eu
cd "$(dirname "$0")"
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"

render() { # <raw dir> <out dir> <width> <height> <extra query>
  mkdir -p "$2"
  for raw in "$1"/*.png; do
    [ -e "$raw" ] || continue
    n=$(basename "$raw" .png)
    "$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
      --window-size="$3,$4" --allow-file-access-from-files \
      --screenshot="$PWD/$2/$n.png" "file://$PWD/frame.html?shot=$n$5" 2>/dev/null </dev/null
    echo "$2/$n.png"
  done
}

render raw out 1080 1920 ""
render raw-tablet out-tablet 2560 1440 "&device=tablet"

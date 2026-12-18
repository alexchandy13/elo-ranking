#!/bin/sh
# Save the sprite gallery as web/gallery.png, to view in VS Code or any image viewer.
# Usage: web/render_gallery.sh ["Player A" "Player B"]
cd "$(dirname "$0")" || exit 1
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
[ -x "$CHROME" ] || CHROME=$(command -v google-chrome || command -v chromium)
Q=""
if [ -n "$1" ]; then Q="?a=$(python3 -c 'import sys,urllib.parse;print(urllib.parse.quote(sys.argv[1]))' "$1")&b=$(python3 -c 'import sys,urllib.parse;print(urllib.parse.quote(sys.argv[1]))' "${2:-$1}")"; fi
TMP=$(mktemp -d)
"$CHROME" --headless=new --disable-gpu --user-data-dir="$TMP" --hide-scrollbars \
  --window-size=1250,4300 --virtual-time-budget=2000 \
  --screenshot="$PWD/gallery.png" "file://$PWD/gallery.html$Q" 2>/dev/null
rm -rf "$TMP"
echo "Wrote web/gallery.png"

#!/usr/bin/env bash
# Pinnacle Video Studio - polish sources, render the 9:16 short, cover still and review sheet.
# Usage: tools/render.sh edits/<id>.json [--draft]
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
EDIT="$(realpath "$1")"; MODE="${2:-}"
ID="$(python3 -c "import json,sys;print(json.load(open(sys.argv[1]))['id'])" "$EDIT")"
COVER="$(python3 -c "import json,sys;print(json.load(open(sys.argv[1])).get('cover',0.6))" "$EDIT")"
OUT="$ROOT/out/$ID"; mkdir -p "$OUT"

python3 "$ROOT/tools/polish.py" "$EDIT"

cd "$ROOT/studio"
SCALE=1; CRF=16; NAME="$ID"
if [[ "$MODE" == "--draft" ]]; then SCALE=0.5; CRF=26; NAME="$ID-draft"; fi
npx remotion render src/index.ts Short "$OUT/$NAME.mp4" --props="$EDIT" \
  --codec=h264 --crf=$CRF --pixel-format=yuv420p --scale=$SCALE --muted --log=error
FR=$(python3 -c "print(round(float('$COVER')*30))")
npx remotion still src/index.ts Short "$OUT/$ID-cover.png" --props="$EDIT" --frame=$FR --log=error
# review sheet: one frame per second
ffmpeg -v error -y -i "$OUT/$NAME.mp4" -vf "fps=1,scale=270:-1,tile=8x2:padding=6:color=0x020306" -frames:v 1 "$OUT/$NAME-sheet.jpg"
DUR=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUT/$NAME.mp4")
echo "done: $OUT/$NAME.mp4 (${DUR}s)  cover: $OUT/$ID-cover.png  sheet: $OUT/$NAME-sheet.jpg"

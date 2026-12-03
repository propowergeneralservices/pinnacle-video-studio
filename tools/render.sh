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
python3 "$ROOT/tools/ai_fx.py" "$EDIT"
# props = edit + manifest (clip fps, AI subject track, matte frame count, freeze box)
PROPS="$OUT/props.json"
python3 - "$EDIT" "$ROOT/studio/public/clips/$ID/manifest.json" "$PROPS" <<'PY'
import json, sys
e = json.load(open(sys.argv[1])); m = json.load(open(sys.argv[2]))
e["manifest"] = m
# resolve look defaults explicitly: Remotion merges these props over the composition's defaultProps
look = e.setdefault("look", "hud")
e.setdefault("hud", look == "hud"); e.setdefault("logoBug", look != "cinema"); e.setdefault("sweep", False)
json.dump(e, open(sys.argv[3], "w"))
PY

cd "$ROOT/studio"
SCALE=1; CRF=16; NAME="$ID"
if [[ "$MODE" == "--draft" ]]; then SCALE=0.5; CRF=26; NAME="$ID-draft"; fi
npx remotion render src/index.ts Short "$OUT/$NAME.mp4" --props="$PROPS" \
  --codec=h264 --crf=$CRF --pixel-format=yuv420p --scale=$SCALE --muted --log=error
# cover from the rendered video (a separate still render can miss the AI cutout layer)
ffmpeg -v error -y -ss "$COVER" -i "$OUT/$NAME.mp4" -frames:v 1 "$OUT/$ID-cover.png"
# review sheet: one frame per second
ffmpeg -v error -y -i "$OUT/$NAME.mp4" -vf "fps=1,scale=270:-1,tile=8x4:padding=6:color=0x020306" -frames:v 1 "$OUT/$NAME-sheet.jpg"
DUR=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUT/$NAME.mp4")
echo "done: $OUT/$NAME.mp4 (${DUR}s)  cover: $OUT/$ID-cover.png  sheet: $OUT/$NAME-sheet.jpg"

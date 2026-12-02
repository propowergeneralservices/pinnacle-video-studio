# Pinnacle Video Studio

A workflow that turns real Pinnacle Drone Services job footage into 15–30 s vertical (9:16) videos
for Instagram and Facebook Reels. It uses real footage only, with AI-assisted polish: stabilization,
smooth slow motion, a color grade, sharpening, speed ramps, motion text, light sweeps, a before/after
scan wipe, and an animated logo end card. There's no voiceover and no music: music is added in
Instagram when posting.

## Pipeline

```
Google Drive  ->  inbox/<batch>/         tools/fetch_drive.py  (files shared "anyone with link")
inbox         ->  library/<batch>/       tools/ingest.py       shots split + scored (OpenCV), contact sheets
library       ->  edits/<id>.json        Claude picks shots, writes the edit (owner approves the plan)
edit          ->  studio/public/clips/   tools/polish.py       trim, stabilize, slow-mo, grade, 9:16
edit          ->  out/<id>/<id>.mp4      tools/render.sh       Remotion render + cover + review sheet
```

## Commands

```bash
python3 tools/fetch_drive.py wash-dec <drive-link> <drive-link> ...
python3 tools/ingest.py inbox/wash-dec
tools/render.sh edits/<id>.json --draft     # half-res, fast check
tools/render.sh edits/<id>.json             # final 1080x1920
cd studio && npx remotion studio            # live preview / tweak
```

## Edit file (edits/<id>.json)

- `sources`: raw files and polish settings. Settings are `in`/`out`, `fit` (`cover` crops to 9:16;
  `frame` keeps the full wide frame over a blurred fill), `cropX`, `stabilize`, `slowmo`, and `grade`
  (`clean`, `punchy`, `natural` or `none`).
- `shots`, played in order:
  - `clip` with `from`, `dur`, `speed`, or a `ramp` of `[{dur, speed}]`
  - `photo`, which gets a Ken Burns move
  - `compare`, a before/after scan wipe
  - `end`, the logo, CTA, phone, website and credentials card
  
  `clip` and `photo` shots also take camera settings: `zoom: [start, end]`, `pan`, and `punch`.
- `texts` (film seconds): `hook`, `title`, `tag` (a HUD chip) or `caption`. `[word]` colors a word
  brand blue, and `\n` breaks a line.
- `hud`, `logoBug`, `sweep`: decoration toggles, all on by default.
- `cover`: the second used for the cover image.

See `edits/_site-test.json` for a working example. It's an engine test built from website media, not a
deliverable.

## Brand (from pinnacledroneservicesllc.com)

- Colors: black `#020306`, navy `#021230`, cobalt `#0070E0`, electric `#0084FF`, sky `#4EC3FF`,
  chrome `#C9D1DB`, steel `#A3AEBF`.
- Fonts: Saira (display) and Instrument Sans (body), bundled in `studio/public/fonts`.
- Logo: `studio/public/brand/`. The peaks mark is cut from the transparent logo.
- On-screen facts are defined only in `studio/src/brand.ts` (phone, site, CTA, credentials). Every
  line there is published on the website.

## Rules

- Real footage only. Generated imagery never shows cleaning results.
- Never put claims on screen that the website or the owner hasn't confirmed: no invented times,
  prices or "before" states.
- Before/after shots must be the same surface from a real job.
- Keep text inside the Reels safe area: top ~210 px, bottom ~460 px and right ~140 px are platform UI.
- Polish warns when a crop is upscaled more than 1.6×. Use the original 4K or 2.7K files, not phone
  exports or website copies.

## Setup in a fresh container

```bash
pip install opencv-python-headless faster-whisper scenedetect numpy pillow
cd studio && npm install
```

Remotion is free for teams of up to 3 people. Larger companies need a license from remotion.dev.

## Restore from the backup file

```bash
mkdir pinnacle-video-studio && tar -xzf pinnacle-video-studio-backup-*.tgz -C pinnacle-video-studio
cd pinnacle-video-studio
pip install opencv-python-headless faster-whisper scenedetect numpy pillow
cd studio && npm install
```

Allow these hosts in the cloud environment's network settings: pinnacledroneservicesllc.com,
drive.google.com and drive.usercontent.google.com.

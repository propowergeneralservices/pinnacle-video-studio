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
edit          ->  studio/public/clips/   tools/ai_fx.py        local AI passes (depth + cutout models)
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

- `look`: `cinema` (grain, deep vignette, soft letterbox, light-leak end card), `hud` (telemetry
  strip, REC/timecode, scanlines, corner brackets, glitch end card) or `clean` (minimal, big type,
  phone-number end card). Each video should use a different look and pacing.
- `sources`: raw files plus polish settings: `in`/`out`, `fit` (`cover` | `frame`), `cropX`,
  `stabilize`, `slowmo`, `grade` (`clean` | `punchy` | `natural` | `none`), and an optional `ai` block:
  - `matte: true`: per-frame AI subject cutout and body track. Enables `behind` text and `reticle`.
  - `scan: true`: colorized depth "AI vision" pass for a `scan` reveal.
  - `dof: {from, to}`: AI rack focus. Values are 0..1 depth or `"subject"` (auto-focus on the subject).
  - `freeze: {t}`: BiRefNet cutout at t seconds, used by a `freeze` shot.
  - `parallax: {dur, move: dolly|orbit|rise, amount}`: turns a still photo into a 3D depth move.
    Keep `amount` at 0.6 or less to avoid warping.
- `shots`, played in order. Every shot takes `dur` and `tin`, the entry transition: `cut`, `leak`,
  `glitch`, `zoom`, `whip`, `flash`, `dip` or `sweep`.
  - `clip`: `from`, `speed` or `ramp`, `variant` (`dof` | `parallax`), `fx`
    (`{chroma, glow, trail}`), `scan: {at, dur}`, `behind` (shot-relative text drawn behind the
    subject) and `reticle: {label, sub}`.
  - `photo`: a Ken Burns move.
  - `freeze`: the world dims and blurs while the AI cutout pops forward. Takes `callouts`
    `[{text, ax, ay, tx, ty}]` in 1080x1920 pixels.
  - `split`: up to three vertical `panels` sliding in.
  - `compare`: a before/after wipe. Only for real same-surface pairs; never fake one.
  - `end`: the logo/CTA card, styled by `look`.

  `clip` and `photo` shots also take camera settings: `zoom: [start, end]`, `pan` and `punch`.
- `texts` (film seconds): `hook`, `title`, `tag`, `caption`, `cine` (wide-tracked lower third),
  `mega` (giant word), `type` (typewriter) or `stack` (lines slam in). Each takes optional `y` and
  `size`. `[word]` colors a word blue and `\n` breaks a line.
- `hud`, `logoBug`, `sweep`: override the look's defaults.
- `cover`: the second used for the cover image. Don't land it on a flash or transition.

AI models (CPU, ONNX) live in `models/hf/` and are gitignored. To download them:
`HF_HUB_DISABLE_XET=1 python3 -c "from huggingface_hub import snapshot_download as d; d('onnx-community/depth-anything-v2-small', local_dir='models/hf/depth-anything-v2-small'); d('onnx-community/BiRefNet_lite-ONNX', local_dir='models/hf/BiRefNet_lite-ONNX')"`.
Run one ai_fx job at a time: a matte on a long slow-mo clip uses several GB of RAM.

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
pip install opencv-python-headless faster-whisper scenedetect numpy pillow onnxruntime huggingface_hub
cd studio && npm install
```

Remotion is free for teams of up to 3 people. Larger companies need a license from remotion.dev.

## Restore from the backup file

```bash
mkdir pinnacle-video-studio && tar -xzf pinnacle-video-studio-backup-*.tgz -C pinnacle-video-studio
cd pinnacle-video-studio
pip install opencv-python-headless faster-whisper scenedetect numpy pillow onnxruntime huggingface_hub
cd studio && npm install
```

Allow these hosts in the cloud environment's network settings: pinnacledroneservicesllc.com,
drive.google.com, drive.usercontent.google.com, huggingface.co and us.aws.cdn.hf.co.

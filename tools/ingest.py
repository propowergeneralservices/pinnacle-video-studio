#!/usr/bin/env python3
"""Pinnacle Video Studio - footage ingest and shot scoring.

Scans a folder of raw videos and photos, splits videos into shots, scores every
shot with OpenCV, and writes:

  library/<batch>/library.json     every shot / photo with metrics + score
  library/<batch>/sheets/*.jpg     labelled contact sheets for picking shots

Usage:
  python3 tools/ingest.py inbox/<batch> [--batch NAME]

Scores are a guide for choosing, not a verdict. The editor still looks at the
contact sheets before building an edit.
"""
import argparse
import json
import math
import os
import subprocess
import sys
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
VIDEO_EXT = {".mp4", ".mov", ".m4v", ".avi", ".mkv", ".mts", ".lrv"}
PHOTO_EXT = {".jpg", ".jpeg", ".png", ".heic", ".webp", ".dng"}
SAMPLE_FPS = 4  # frames per second analysed
ANALYSIS_W = 480


def probe(path: Path) -> dict:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
         "stream=width,height,r_frame_rate,avg_frame_rate,codec_name,pix_fmt,color_transfer:"
         "stream_side_data=rotation:format=duration",
         "-of", "json", str(path)],
        capture_output=True, text=True, check=True).stdout
    j = json.loads(out)
    s = j["streams"][0]
    num, den = (int(x) for x in s["r_frame_rate"].split("/"))
    rot = 0
    for sd in s.get("side_data_list", []) or []:
        if "rotation" in sd:
            rot = int(sd["rotation"])
    w, h = s["width"], s["height"]
    if abs(rot) in (90, 270):
        w, h = h, w
    return {
        "width": w, "height": h, "fps": round(num / den, 3) if den else 0,
        "duration": float(j["format"].get("duration", 0)),
        "codec": s.get("codec_name"), "pix_fmt": s.get("pix_fmt"),
        "hdr": s.get("color_transfer") in ("smpte2084", "arib-std-b67"),
        "log_profile_suspect": False,
    }


def detect_shots(path: Path, duration: float) -> list[tuple[float, float]]:
    """Hard-cut detection with PySceneDetect; whole clip if none found."""
    try:
        from scenedetect import detect, ContentDetector
        scenes = detect(str(path), ContentDetector(threshold=27.0, min_scene_len=15))
        shots = [(s.get_seconds(), e.get_seconds()) for s, e in scenes]
    except Exception as exc:  # pragma: no cover
        print(f"  scene detect failed ({exc}); treating as one shot")
        shots = []
    if not shots:
        shots = [(0.0, duration)]
    # split very long shots into ~6 s windows so scores stay local
    out = []
    for s, e in shots:
        n = max(1, math.ceil((e - s) / 6.0))
        step = (e - s) / n
        out += [(s + i * step, s + (i + 1) * step) for i in range(n)]
    return [(round(s, 3), round(e, 3)) for s, e in out if e - s >= 0.5]


def frame_metrics(gray: np.ndarray, bgr: np.ndarray) -> dict:
    sharp = cv2.Laplacian(gray, cv2.CV_64F).var()
    bright = float(gray.mean())
    contrast = float(gray.std())
    clipped_hi = float((gray > 250).mean())
    clipped_lo = float((gray < 5).mean())
    b, g, r = cv2.split(bgr.astype(np.float32))
    rg, yb = r - g, 0.5 * (r + g) - b
    colorful = math.sqrt(rg.std() ** 2 + yb.std() ** 2) + 0.3 * math.sqrt(rg.mean() ** 2 + yb.mean() ** 2)
    return dict(sharp=sharp, bright=bright, contrast=contrast,
                clip_hi=clipped_hi, clip_lo=clipped_lo, colorful=colorful)


def analyse_window(cap, fps: float, start: float, end: float) -> dict:
    step = max(1, int(round(fps / SAMPLE_FPS)))
    f0, f1 = int(start * fps), int(end * fps)
    cap.set(cv2.CAP_PROP_POS_FRAMES, f0)
    prev, mets, flows, jitter, keyframes = None, [], [], [], []
    idx = f0
    while idx < f1:
        ok, frame = cap.read()
        if not ok:
            break
        if (idx - f0) % step == 0:
            h, w = frame.shape[:2]
            small = cv2.resize(frame, (ANALYSIS_W, int(h * ANALYSIS_W / w)), interpolation=cv2.INTER_AREA)
            gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
            mets.append(frame_metrics(gray, small))
            if prev is not None:
                flow = cv2.calcOpticalFlowFarneback(prev, gray, None, 0.5, 3, 15, 3, 5, 1.2, 0)
                mag = np.linalg.norm(flow, axis=2)
                flows.append(float(mag.mean()))
                # global (camera) motion = median flow vector; jitter = its change frame to frame
                jitter.append((float(np.median(flow[..., 0])), float(np.median(flow[..., 1]))))
            prev = gray
            keyframes.append(small)
        idx += 1
    if not mets:
        return {}
    agg = {k: float(np.mean([m[k] for m in mets])) for k in mets[0]}
    agg["motion"] = float(np.mean(flows)) if flows else 0.0
    if len(jitter) >= 3:
        j = np.array(jitter)
        agg["shake"] = float(np.mean(np.linalg.norm(np.diff(j, axis=0), axis=1)))
    else:
        agg["shake"] = 0.0
    agg["_frames"] = keyframes
    return agg


def score(m: dict, is_photo=False) -> tuple[float, list[str]]:
    """0-100 usability score + human-readable flags."""
    flags = []
    s_sharp = min(1.0, math.log10(1 + m["sharp"]) / 3.0)          # ~1000 var -> 1.0
    if m["sharp"] < 60:
        flags.append("soft/blurry")
    expo = 1.0 - min(1.0, abs(m["bright"] - 118) / 118)
    if m["bright"] < 50:
        flags.append("dark")
    if m["bright"] > 200 or m["clip_hi"] > 0.12:
        flags.append("blown highlights")
    s_con = min(1.0, m["contrast"] / 60)
    if m["contrast"] < 25:
        flags.append("flat/low contrast (maybe LOG - grade needed)")
    s_col = min(1.0, m["colorful"] / 60)
    total = 35 * s_sharp + 25 * expo + 15 * s_con + 10 * s_col
    if is_photo:
        total += 15
    else:
        motion = m.get("motion", 0)
        # some motion is good (drone moving, spray), chaos is bad
        s_mot = 1.0 - min(1.0, abs(motion - 2.5) / 6)
        shake = m.get("shake", 0)
        s_stab = 1.0 - min(1.0, shake / 2.0)
        if shake > 1.0:
            flags.append("shaky - stabilize")
        if motion < 0.3:
            flags.append("static")
        total += 8 * s_mot + 7 * s_stab
    return round(total, 1), flags


def label(img, text, sub=None):
    out = img.copy()
    cv2.rectangle(out, (0, 0), (out.shape[1], 30 if not sub else 52), (8, 12, 24), -1)
    cv2.putText(out, text, (8, 21), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 200, 80), 1, cv2.LINE_AA)
    if sub:
        cv2.putText(out, sub, (8, 44), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (230, 235, 245), 1, cv2.LINE_AA)
    return out


def tile(images, cols, cell_w=360):
    """Fixed-size cells (letterboxed) so one tall photo can't blow up a whole row."""
    cell_h = int(cell_w * 0.62)
    rows = math.ceil(len(images) / cols)
    sheet = np.full((rows * cell_h, cols * cell_w, 3), 10, np.uint8)
    for i, im in enumerate(images):
        h, w = im.shape[:2]
        k = min(cell_w / w, cell_h / h)
        c = cv2.resize(im, (max(1, int(w * k)), max(1, int(h * k))))
        r, col = divmod(i, cols)
        y0 = r * cell_h + (cell_h - c.shape[0]) // 2
        x0 = col * cell_w + (cell_w - c.shape[1]) // 2
        sheet[y0:y0 + c.shape[0], x0:x0 + c.shape[1]] = c
    return sheet


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("folder")
    ap.add_argument("--batch")
    a = ap.parse_args()
    src = Path(a.folder).resolve()
    batch = a.batch or src.name
    out = ROOT / "library" / batch
    (out / "sheets").mkdir(parents=True, exist_ok=True)

    lib = {"batch": batch, "source": str(src), "videos": [], "photos": []}
    files = sorted(p for p in src.rglob("*") if p.is_file())
    for p in files:
        ext = p.suffix.lower()
        rel = str(p.relative_to(src))
        if ext in VIDEO_EXT:
            print(f"video  {rel}")
            info = probe(p)
            cap = cv2.VideoCapture(str(p))
            shots = []
            sheet_cells = []
            for i, (s, e) in enumerate(detect_shots(p, info["duration"])):
                m = analyse_window(cap, info["fps"], s, e)
                if not m:
                    continue
                frames = m.pop("_frames")
                sc, flags = score(m)
                sid = f"{p.stem}#{i:02d}"
                shots.append({"id": sid, "start": s, "end": e, "dur": round(e - s, 2),
                              "score": sc, "flags": flags,
                              **{k: round(v, 3) for k, v in m.items()}})
                picks = [frames[0], frames[len(frames) // 2], frames[-1]]
                for j, f in enumerate(picks):
                    t = s + (e - s) * (0, 0.5, 1)[j]
                    sub = f"score {sc}  {', '.join(flags)[:40]}" if j == 0 else None
                    sheet_cells.append(label(f, f"{sid} @{t:.1f}s", sub))
            cap.release()
            if sheet_cells:
                sheet_path = out / "sheets" / f"{p.stem}.jpg"
                cv2.imwrite(str(sheet_path), tile(sheet_cells, 3), [cv2.IMWRITE_JPEG_QUALITY, 82])
            orient = "vertical" if info["height"] > info["width"] else "horizontal"
            lib["videos"].append({"file": rel, "path": str(p), **info, "orientation": orient,
                                  "can_punch_in_9x16": info["height"] >= 1920 or info["width"] >= 3240,
                                  "shots": shots})
        elif ext in PHOTO_EXT:
            print(f"photo  {rel}")
            img = cv2.imread(str(p))
            if img is None:
                print("   unreadable (HEIC/DNG need conversion) - skipped")
                lib["photos"].append({"file": rel, "path": str(p), "error": "unreadable"})
                continue
            h, w = img.shape[:2]
            small = cv2.resize(img, (ANALYSIS_W, int(h * ANALYSIS_W / w)), interpolation=cv2.INTER_AREA)
            m = frame_metrics(cv2.cvtColor(small, cv2.COLOR_BGR2GRAY), small)
            sc, flags = score(m, is_photo=True)
            lib["photos"].append({"file": rel, "path": str(p), "width": w, "height": h,
                                  "score": sc, "flags": flags, **{k: round(v, 3) for k, v in m.items()},
                                  "_thumb": small})
        else:
            print(f"skip   {rel}")

    thumbs = [label(ph.pop("_thumb"), Path(ph["file"]).stem[:28], f"score {ph['score']} {' '.join(ph['flags'])[:30]}")
              for ph in lib["photos"] if "_thumb" in ph]
    if thumbs:
        cv2.imwrite(str(out / "sheets" / "_photos.jpg"), tile(thumbs, 4, 300), [cv2.IMWRITE_JPEG_QUALITY, 82])

    all_shots = [s for v in lib["videos"] for s in v["shots"]]
    lib["top_shots"] = [s["id"] for s in sorted(all_shots, key=lambda s: -s["score"])[:15]]
    (out / "library.json").write_text(json.dumps(lib, indent=2))
    print(f"\n{len(lib['videos'])} videos, {len(all_shots)} shots, {len(lib['photos'])} photos")
    print(f"library -> {out/'library.json'}\nsheets  -> {out/'sheets'}")


if __name__ == "__main__":
    sys.exit(main())

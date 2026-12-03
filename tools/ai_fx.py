#!/usr/bin/env python3
"""Pinnacle Video Studio - AI effects pass (runs after polish.py).

Local models (CPU, ONNX):
  Depth Anything V2 small   per-pixel depth  -> parallax, depth of field, depth scan, subject matte
  BiRefNet lite             subject cutout   -> freeze-frame pop-outs

Per-source "ai" block in edits/<id>.json:
  "ai": {
    "matte":  true,                      # per-frame subject matte -> <key>_fg/00000.png (RGBA) + track
    "scan":   true,                      # colourised depth "AI vision" pass -> <key>_scan.mp4
    "dof":    {"from": 0.2, "to": 0.85}, # rack focus far->near (0..1 depth) -> <key>_dof.mp4
    "freeze": {"t": 1.2},                # BiRefNet cutout at t -> <key>_freeze_bg.jpg / _freeze_fg.png
    "parallax": {"dur": 3.5, "move": "dolly"|"orbit"|"rise", "amount": 1.0}   # photos -> <key>_parallax.mp4
  }

Writes results into the clip manifest so the timeline knows fps/frames/track.
Usage: python3 tools/ai_fx.py edits/<id>.json [--only KEY] [--force]
"""
import argparse
import glob
import json
import subprocess
import sys
from pathlib import Path

import cv2
import numpy as np
import onnxruntime as ort

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "studio" / "public"
MEAN = np.array([0.485, 0.456, 0.406], np.float32)
STD = np.array([0.229, 0.224, 0.225], np.float32)
W, H = 1080, 1920
_sessions = {}


def session(name):
    if name not in _sessions:
        pat = {"depth": "models/hf/*depth-anything*/**/onnx/model.onnx",
               "seg": "models/hf/*BiRefNet_lite*/**/onnx/model.onnx"}[name]
        files = glob.glob(str(ROOT / pat), recursive=True)
        if not files:
            sys.exit(f"model for {name} missing - see README (models download)")
        so = ort.SessionOptions()
        so.intra_op_num_threads = 4
        _sessions[name] = ort.InferenceSession(files[0], so, providers=["CPUExecutionProvider"])
    return _sessions[name]


def prep(bgr, w, h):
    rgb = cv2.cvtColor(cv2.resize(bgr, (w, h), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2RGB).astype(np.float32) / 255
    return ((rgb - MEAN) / STD).transpose(2, 0, 1)[None].astype(np.float32)


def depth_raw(bgr):
    """Relative inverse depth (bigger = nearer) at the frame's size."""
    h, w = bgr.shape[:2]
    portrait = h > w
    iw, ih = (518, 924) if portrait else (924, 518)
    out = session("depth").run(None, {"pixel_values": prep(bgr, iw, ih)})[0][0]
    return cv2.resize(out, (w, h), interpolation=cv2.INTER_LINEAR)


def cutout(bgr):
    m = session("seg").run(None, {"input_image": prep(bgr, 1024, 1024)})[0][0, 0]
    m = 1 / (1 + np.exp(-m))
    return cv2.resize(m, (bgr.shape[1], bgr.shape[0]), interpolation=cv2.INTER_LINEAR)


def read_frames(path):
    cap = cv2.VideoCapture(str(path))
    fps = cap.get(cv2.CAP_PROP_FPS) or 30
    frames = []
    while True:
        ok, f = cap.read()
        if not ok:
            break
        frames.append(f)
    cap.release()
    return frames, fps


def depth_sequence(frames, fps):
    """Depth for every frame, normalised per clip (no flicker), lightly smoothed in time."""
    step = 2 if fps > 40 else 1
    keys = {}
    for i in range(0, len(frames), step):
        keys[i] = depth_raw(frames[i])
        print(f"\r    depth {i+1}/{len(frames)}", end="", flush=True)
    last = max(keys)
    if last != len(frames) - 1:
        keys[len(frames) - 1] = depth_raw(frames[-1])
    print()
    ks = sorted(keys)
    allv = np.concatenate([keys[k][::8, ::8].ravel() for k in ks])
    lo, hi = np.percentile(allv, 2), np.percentile(allv, 98)
    seq, prev = [], None
    for i in range(len(frames)):
        if i in keys:
            d = keys[i]
        else:
            a = max(k for k in ks if k < i)
            b = min(k for k in ks if k > i)
            t = (i - a) / (b - a)
            d = keys[a] * (1 - t) + keys[b] * t
        d = np.clip((d - lo) / (hi - lo + 1e-6), 0, 1).astype(np.float32)
        prev = d if prev is None else 0.55 * d + 0.45 * prev
        seq.append(prev)
    return seq


def writer(path, fps, size=(W, H)):
    return subprocess.Popen(
        ["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{size[0]}x{size[1]}",
         "-r", str(fps), "-i", "-", "-c:v", "libx264", "-preset", "medium", "-crf", "16", "-pix_fmt", "yuv420p",
         "-g", str(int(round(fps))), "-movflags", "+faststart", str(path)], stdin=subprocess.PIPE)


# brand ramp for the depth scan: night -> cobalt -> electric -> sky -> white (near)
RAMP = np.array([[2, 3, 6], [48, 18, 2], [184, 91, 1], [224, 112, 0], [255, 132, 0], [255, 195, 78], [254, 252, 250]], np.float32)


def colourise(d):
    x = d * (len(RAMP) - 1)
    i = np.clip(x.astype(int), 0, len(RAMP) - 2)
    t = (x - i)[..., None]
    return RAMP[i] * (1 - t) + RAMP[i + 1] * t


def make_scan(frames, depths, fps, dst):
    p = writer(dst, fps)
    yy, xx = np.mgrid[0:H, 0:W]
    grid = (((xx % 90) < 2) | ((yy % 90) < 2)).astype(np.float32)[..., None]
    for f, d in zip(frames, depths):
        col = colourise(d)
        iso = ((d * 14) % 1.0)
        lines = (iso < 0.07).astype(np.float32)[..., None]
        edges = cv2.Canny(cv2.cvtColor(f, cv2.COLOR_BGR2GRAY), 60, 140).astype(np.float32)[..., None] / 255
        out = col * 0.92 + lines * np.array([255, 220, 120], np.float32) * 0.55 + edges * 255 * 0.35 + grid * 30
        p.stdin.write(np.clip(out, 0, 255).astype(np.uint8).tobytes())
    p.stdin.close()
    p.wait()


def subject_depth(d):
    """Median depth of the nearest Otsu layer (the subject) - used for 'subject' focus."""
    d8 = (d * 255).astype(np.uint8)
    thr, m = cv2.threshold(d8, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    v = d[m > 0]
    return float(np.median(v)) if v.size else 0.8


def make_dof(frames, depths, fps, dst, f_from, f_to):
    """Rack focus. f_from / f_to are 0..1 depth (0 far, 1 near) or "subject" (auto-focus on the subject)."""
    p = writer(dst, fps)
    n = len(frames)
    subj, prev = [], None
    for d in depths:
        v = subject_depth(d) if "subject" in (f_from, f_to) else 0.0
        prev = v if prev is None else 0.85 * prev + 0.15 * v
        subj.append(prev)
    for i, (f, d) in enumerate(zip(frames, depths)):
        t = i / max(1, n - 1)
        t = t * t * (3 - 2 * t)
        a = subj[i] if f_from == "subject" else float(f_from)
        b = subj[i] if f_to == "subject" else float(f_to)
        focus = a + (b - a) * t
        small = cv2.resize(f, (W // 2, H // 2))
        b1 = cv2.resize(cv2.GaussianBlur(small, (0, 0), 6), (W, H)).astype(np.float32)
        b2 = cv2.resize(cv2.GaussianBlur(small, (0, 0), 16), (W, H)).astype(np.float32)
        coc = np.clip((np.abs(d - focus) - 0.07) * 3.4, 0, 1)[..., None]  # dead zone keeps the focal plane crisp
        sharp = f.astype(np.float32)
        out = np.where(coc < 0.5, sharp * (1 - coc * 2) + b1 * coc * 2, b1 * (2 - coc * 2) + b2 * (coc * 2 - 1))
        p.stdin.write(np.clip(out, 0, 255).astype(np.uint8).tobytes())
        print(f"\r    dof {i+1}/{n}", end="", flush=True)
    print()
    p.stdin.close()
    p.wait()


def make_matte(frames, depths, outdir: Path):
    outdir.mkdir(parents=True, exist_ok=True)
    track = []
    thr_prev = None
    for i, (f, d) in enumerate(zip(frames, depths)):
        d8 = (d * 255).astype(np.uint8)
        thr, _ = cv2.threshold(d8, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
        thr = thr / 255
        thr = thr if thr_prev is None else 0.7 * thr_prev + 0.3 * thr
        thr_prev = thr
        a = np.clip((d - thr) / 0.06 + 0.5, 0, 1)
        a = cv2.GaussianBlur(a, (0, 0), 1.2)
        # largest component only -> stable subject + track box
        n, lab, stats, cent = cv2.connectedComponentsWithStats((a > 0.5).astype(np.uint8), 8)
        if n > 1:
            k = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
            subj = (lab == k).astype(np.uint8)
            keep = cv2.dilate(subj, np.ones((15, 15), np.uint8)).astype(np.float32)
            a = a * cv2.GaussianBlur(keep, (0, 0), 4)
            # track box = the solid body: opening strips thin hose, arms and legs
            body = cv2.morphologyEx(subj, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (41, 41)))
            nb, lb, sb, cb = cv2.connectedComponentsWithStats(body, 8)
            if nb > 1:
                kb = 1 + int(np.argmax(sb[1:, cv2.CC_STAT_AREA]))
                x, y, w, h, area = sb[kb]
                c = cb[kb]
            else:
                x, y, w, h, area = stats[k]
                c = cent[k]
            track.append({"x": int(x), "y": int(y), "w": int(w), "h": int(h), "cx": float(c[0]), "cy": float(c[1]), "area": int(area)})
        else:
            track.append(None)
        rgba = np.dstack([f, (a * 255).astype(np.uint8)])
        cv2.imwrite(str(outdir / f"{i:05d}.png"), rgba, [cv2.IMWRITE_PNG_COMPRESSION, 3])
        print(f"\r    matte {i+1}/{len(frames)}", end="", flush=True)
    print()
    # smooth the track (EMA) and fill gaps
    sm, prev = [], None
    for t in track:
        if t is None:
            t = prev
        if t is not None and prev is not None:
            t = {k: (0.6 * t[k] + 0.4 * prev[k]) for k in t}
        sm.append({k: round(v, 1) for k, v in t.items()} if t else None)
        prev = t
    return sm


def make_parallax(img_path, dst, dur, move, amount):
    img = cv2.imread(str(img_path))
    d = depth_raw(img)
    d = (d - np.percentile(d, 2)) / (np.percentile(d, 98) - np.percentile(d, 2) + 1e-6)
    d = cv2.GaussianBlur(np.clip(d, 0, 1).astype(np.float32), (0, 0), 9)  # soft depth edges = no tearing on thin parts
    ih, iw = img.shape[:2]
    fps = 30
    n = int(round(dur * fps))
    p = writer(dst, fps)
    yy, xx = np.mgrid[0:ih, 0:iw].astype(np.float32)
    cx, cy = iw / 2, ih / 2
    ox, oy = (iw - W) / 2, (ih - H) / 2
    for i in range(n):
        t = i / max(1, n - 1)
        e = t * t * (3 - 2 * t)
        s = amount
        if move == "orbit":
            dx, dy, z = (e - 0.5) * 70 * s, 0, 0.03 * s * e
        elif move == "rise":
            dx, dy, z = 0, (0.5 - e) * 70 * s, 0.02 * s * e
        else:  # dolly in
            dx, dy, z = (e - 0.5) * 18 * s, 0, 0.09 * s * e
        scale = 1 + z * (0.35 + d)            # near pixels grow faster than far ones
        mx = cx + (xx - cx) / scale - dx * d
        my = cy + (yy - cy) / scale - dy * d
        frame = cv2.remap(img, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        crop = frame[int(oy):int(oy) + H, int(ox):int(ox) + W]
        p.stdin.write(np.ascontiguousarray(crop).tobytes())
        print(f"\r    parallax {i+1}/{n}", end="", flush=True)
    print()
    p.stdin.close()
    p.wait()


def frame_at(path, t):
    cap = cv2.VideoCapture(str(path))
    cap.set(cv2.CAP_PROP_POS_MSEC, t * 1000)
    ok, f = cap.read()
    cap.release()
    return f


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("edit")
    ap.add_argument("--only")
    ap.add_argument("--force", action="store_true")
    a = ap.parse_args()
    edit = json.loads(Path(a.edit).read_text())
    outdir = PUBLIC / "clips" / edit["id"]
    mpath = outdir / "manifest.json"
    manifest = json.loads(mpath.read_text())
    for key, src in edit["sources"].items():
        ai = src.get("ai")
        if not ai or (a.only and key != a.only):
            continue
        entry = manifest.get(key, {})
        sig = json.dumps([ai, entry.get("sig")], sort_keys=True)
        if not a.force and entry.get("aiSig") == sig:
            print(f"[{key}] ai up to date")
            continue
        print(f"[{key}] AI pass: {', '.join(ai)}")
        if entry.get("kind") == "photo":
            if "parallax" in ai:
                pa = ai["parallax"]
                make_parallax(outdir / f"{key}.jpg", outdir / f"{key}_parallax.mp4",
                              pa.get("dur", 3.5), pa.get("move", "dolly"), pa.get("amount", 1.0))
            if "freeze" in ai:
                img = cv2.imread(str(outdir / f"{key}.jpg"))
                img = img[(img.shape[0] - H) // 2:(img.shape[0] - H) // 2 + H, (img.shape[1] - W) // 2:(img.shape[1] - W) // 2 + W]
                m = cutout(img)
                cv2.imwrite(str(outdir / f"{key}_freeze_bg.jpg"), img, [cv2.IMWRITE_JPEG_QUALITY, 92])
                cv2.imwrite(str(outdir / f"{key}_freeze_fg.png"), np.dstack([img, (m * 255).astype(np.uint8)]))
        else:
            clip = outdir / f"{key}.mp4"
            if "freeze" in ai:
                f = frame_at(clip, ai["freeze"].get("t", 0))
                m = cutout(f)
                cv2.imwrite(str(outdir / f"{key}_freeze_bg.jpg"), f, [cv2.IMWRITE_JPEG_QUALITY, 92])
                cv2.imwrite(str(outdir / f"{key}_freeze_fg.png"), np.dstack([f, (m * 255).astype(np.uint8)]))
                ys, xs = np.where(m > 0.5)
                if len(xs):
                    entry["freezeBox"] = [int(xs.min()), int(ys.min()), int(xs.max() - xs.min()), int(ys.max() - ys.min())]
            if any(k in ai for k in ("matte", "scan", "dof")):
                frames, fps = read_frames(clip)
                depths = depth_sequence(frames, fps)
                if "scan" in ai:
                    make_scan(frames, depths, fps, outdir / f"{key}_scan.mp4")
                if "dof" in ai:
                    make_dof(frames, depths, fps, outdir / f"{key}_dof.mp4", ai["dof"].get("from", 0.2), ai["dof"].get("to", 0.85))
                if "matte" in ai:
                    entry["track"] = make_matte(frames, depths, outdir / f"{key}_fg")
                    entry["fgFrames"] = len(frames)
        entry["aiSig"] = sig
        manifest[key] = entry
        mpath.write_text(json.dumps(manifest))
    print(f"manifest -> {mpath.relative_to(ROOT)}")


if __name__ == "__main__":
    main()

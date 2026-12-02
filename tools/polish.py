#!/usr/bin/env python3
"""Pinnacle Video Studio - polish source clips for an edit.

Reads the "sources" block of an edit file (edits/<id>.json) and writes graded,
stabilised, 9:16 clips into studio/public/clips/<id>/ that the Remotion
timeline plays.

Per source options (all optional except file):
  file        path to the raw video/photo (relative to the repo root or absolute)
  in, out     seconds to keep from the raw file (video)
  fit         "cover"  crop to fill 9:16 (default)
              "frame"  keep the whole wide frame, centred over a blurred fill
  cropX       0..1 horizontal centre of the 9:16 crop (default 0.5)
  cropY       0..1 vertical centre when the source is taller than 9:16
  stabilize   true -> two-pass vid.stab (drone footage in wind, handheld)
  slowmo      true -> motion-interpolate to 60 fps so 0.5x looks smooth
              (skipped when the source is already >= 50 fps)
  grade       "clean" (default) | "punchy" | "natural" | "none"
  denoise     true (default) light temporal denoise
  sharpen     true (default)

Usage:
  python3 tools/polish.py edits/<id>.json [--only KEY] [--force]
"""
import argparse
import hashlib
import json
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "studio" / "public"
W, H = 1080, 1920
PHOTO_W, PHOTO_H = 1440, 2560  # headroom for Ken Burns moves

GRADES = {
    # cool, crisp, slightly lifted contrast: matches the brand's blue/chrome look
    "clean": "eq=contrast=1.07:saturation=1.12:gamma=0.98,"
             "colorbalance=rs=-0.01:bs=0.015:rh=-0.02:bh=0.035,"
             "curves=all='0/0 0.25/0.22 0.75/0.79 1/1'",
    "punchy": "eq=contrast=1.12:saturation=1.22:gamma=0.97,"
              "colorbalance=bs=0.02:bh=0.04,"
              "curves=all='0/0 0.25/0.2 0.75/0.81 1/1'",
    "natural": "eq=contrast=1.03:saturation=1.05",
    "none": "",
}


def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        sys.stderr.write(r.stderr[-3000:])
        raise SystemExit(f"ffmpeg failed: {' '.join(cmd[:6])} ...")
    return r


def probe(path: Path) -> dict:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
         "stream=width,height,r_frame_rate,color_transfer:stream_side_data=rotation:format=duration",
         "-of", "json", str(path)], capture_output=True, text=True, check=True).stdout
    j = json.loads(out)
    s = j["streams"][0]
    n, d = (int(x) for x in s["r_frame_rate"].split("/"))
    rot = 0
    for sd in s.get("side_data_list", []) or []:
        rot = int(sd.get("rotation", rot))
    w, h = s["width"], s["height"]
    if abs(rot) in (90, 270):
        w, h = h, w
    return {"w": w, "h": h, "fps": n / d if d else 30.0,
            "dur": float(j.get("format", {}).get("duration", 0) or 0),
            "hdr": s.get("color_transfer") in ("smpte2084", "arib-std-b67")}


def frame_chain(info, o, out_w, out_h):
    """Filters that crop/fit to the target and grade. Returns (filter, warnings)."""
    warn = []
    fit = o.get("fit", "cover")
    tone = ""
    if info["hdr"]:
        tone = ("zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,"
                "tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuv420p,")
        warn.append("HDR source tone-mapped to SDR")
    post = []
    if o.get("denoise", True):
        post.append("hqdn3d=1.5:1.5:5:5")
    g = GRADES.get(o.get("grade", "clean"), GRADES["clean"])
    if g:
        post.append(g)
    if o.get("sharpen", True):
        post.append("unsharp=5:5:0.55:5:5:0")
    post_s = ("," + ",".join(post)) if post else ""

    sw, sh = info["w"], info["h"]
    target_ar = out_w / out_h
    if fit == "frame":
        # whole frame fitted to width, over a blurred, darkened cover fill
        fg_h = int(round(out_w * sh / sw / 2) * 2)
        if out_w / sw > 2.0:
            warn.append(f"upscaling {out_w/sw:.1f}x - consider AI upscale")
        f = (f"{tone}split=2[bg][fg];"
             f"[bg]scale={out_w}:{out_h}:force_original_aspect_ratio=increase,crop={out_w}:{out_h},"
             f"boxblur=40:3,eq=brightness=-0.12:saturation=0.8[bgb];"
             f"[fg]scale={out_w}:{fg_h}:flags=lanczos{post_s}[fgs];"
             f"[bgb][fgs]overlay=(W-w)/2:(H-h)/2*{o.get('frameY', 1.0)},setsar=1")
        return f, warn
    # cover crop
    if sw / sh > target_ar:
        cw, ch = int(sh * target_ar) // 2 * 2, sh
        cx = o.get("cropX", 0.5)
        x = int(max(0, min(sw - cw, cx * sw - cw / 2)))
        y = 0
    else:
        cw, ch = sw, int(sw / target_ar) // 2 * 2
        cy = o.get("cropY", 0.5)
        x = 0
        y = int(max(0, min(sh - ch, cy * sh - ch / 2)))
    up = out_h / ch
    if up > 1.6:
        warn.append(f"crop is upscaled {up:.1f}x (soft). Use fit:'frame' or a higher-res source / AI upscale")
    f = f"{tone}crop={cw}:{ch}:{x}:{y},scale={out_w}:{out_h}:flags=lanczos{post_s},setsar=1"
    return f, warn


def polish_video(key, o, src: Path, dst: Path):
    info = probe(src)
    t_in = float(o.get("in", 0))
    t_out = float(o.get("out", info["dur"]))
    dur = max(0.1, t_out - t_in)
    pre = []
    tmp = Path(tempfile.mkdtemp(prefix=f"polish_{key}_"))
    if o.get("stabilize"):
        trf = tmp / "t.trf"
        run(["ffmpeg", "-y", "-v", "error", "-ss", str(t_in), "-t", str(dur), "-i", str(src),
             "-vf", f"vidstabdetect=shakiness=6:accuracy=15:result={trf}", "-f", "null", "-"])
        pre.append(f"vidstabtransform=input={trf}:smoothing=18:optzoom=1:zoomspeed=0.2:interpol=bicubic")
    fps_out = info["fps"]
    if o.get("slowmo"):
        if info["fps"] >= 50:
            print(f"  [{key}] source already {info['fps']:.0f} fps - no interpolation needed")
        else:
            pre.append("minterpolate=fps=60:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1")
            fps_out = 60
    chain, warn = frame_chain(info, o, W, H)
    pre_s = (",".join(pre) + ",") if pre else ""
    if ";" in chain:  # filtergraph with labels
        vf = f"[0:v]{pre_s}{chain}[v]"
        args = ["-filter_complex", vf, "-map", "[v]"]
    else:
        args = ["-vf", pre_s + chain]
    g = int(round(fps_out))
    run(["ffmpeg", "-y", "-v", "error", "-ss", str(t_in), "-t", str(dur), "-i", str(src), *args,
         "-an", "-c:v", "libx264", "-preset", "slow", "-crf", "15", "-pix_fmt", "yuv420p",
         "-g", str(g), "-keyint_min", str(g), "-movflags", "+faststart", str(dst)])
    for w in warn:
        print(f"  [{key}] WARNING {w}")
    out = probe(dst)
    return {"kind": "video", "file": dst.name, "dur": round(out["dur"], 3), "fps": round(out["fps"], 3),
            "srcFps": round(info["fps"], 3), "warnings": warn}


def polish_photo(key, o, src: Path, dst: Path):
    info = probe(src)
    chain, warn = frame_chain({**info, "hdr": False}, {**o, "denoise": False}, PHOTO_W, PHOTO_H)
    if ";" in chain:
        args = ["-filter_complex", f"[0:v]{chain}[v]", "-map", "[v]"]
    else:
        args = ["-vf", chain]
    run(["ffmpeg", "-y", "-v", "error", "-i", str(src), *args, "-frames:v", "1", "-q:v", "2", str(dst)])
    for w in warn:
        print(f"  [{key}] WARNING {w}")
    return {"kind": "photo", "file": dst.name, "warnings": warn}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("edit")
    ap.add_argument("--only")
    ap.add_argument("--force", action="store_true")
    a = ap.parse_args()
    edit_path = Path(a.edit).resolve()
    edit = json.loads(edit_path.read_text())
    eid = edit["id"]
    outdir = PUBLIC / "clips" / eid
    outdir.mkdir(parents=True, exist_ok=True)
    manifest_path = outdir / "manifest.json"
    manifest = json.loads(manifest_path.read_text()) if manifest_path.exists() else {}

    for key, o in edit["sources"].items():
        if a.only and key != a.only:
            continue
        src = Path(o["file"])
        src = src if src.is_absolute() else ROOT / src
        if not src.exists():
            raise SystemExit(f"[{key}] missing source file {src}")
        sig = hashlib.sha1(json.dumps({**o, "mtime": src.stat().st_mtime}, sort_keys=True).encode()).hexdigest()[:12]
        is_photo = src.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"}
        dst = outdir / f"{key}.{'jpg' if is_photo else 'mp4'}"
        if not a.force and manifest.get(key, {}).get("sig") == sig and dst.exists():
            print(f"[{key}] up to date")
            continue
        print(f"[{key}] {src.name} ...")
        res = (polish_photo if is_photo else polish_video)(key, o, src, dst)
        res["sig"] = sig
        manifest[key] = res
        manifest_path.write_text(json.dumps(manifest, indent=2))
        print(f"  -> {dst.relative_to(ROOT)} {res.get('dur', '')}")
    print(f"manifest -> {manifest_path.relative_to(ROOT)}")


if __name__ == "__main__":
    main()

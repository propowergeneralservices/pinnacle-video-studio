#!/usr/bin/env python3
"""Download Google Drive files into inbox/<batch>/.

The Drive connector can list files but can't stream large videos, so files are
pulled over HTTPS. They must be shared as "Anyone with the link can view"
(share the folder once and every file in it inherits that).

Usage:
  python3 tools/fetch_drive.py <batch> <file-id-or-link> [more ...]
  python3 tools/fetch_drive.py <batch> --list ids.txt     # "id<TAB>name" per line
"""
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def file_id(s: str) -> str:
    m = re.search(r"/d/([\w-]{20,})|[?&]id=([\w-]{20,})", s)
    return (m.group(1) or m.group(2)) if m else s.strip()


def fetch(fid: str, dest_dir: Path, name: str | None):
    url = f"https://drive.usercontent.google.com/download?id={fid}&export=download&confirm=t"
    tmp = dest_dir / f".{fid}.part"
    hdr = dest_dir / f".{fid}.hdr"
    subprocess.run(["curl", "-sSL", "--retry", "4", "-D", str(hdr), "-o", str(tmp), url], check=True)
    head = hdr.read_text(errors="ignore")
    ctype = re.findall(r"(?im)^content-type:\s*([^\r\n;]+)", head)
    if ctype and "text/html" in ctype[-1]:
        tmp.unlink(missing_ok=True)
        raise SystemExit(f"{fid}: Drive returned a web page, not the file. Is it shared 'Anyone with the link'?")
    if not name:
        m = re.findall(r'(?i)filename\*?=(?:UTF-8\'\')?"?([^";\r\n]+)', head)
        name = m[-1] if m else fid
    out = dest_dir / name
    tmp.rename(out)
    hdr.unlink(missing_ok=True)
    print(f"{out.relative_to(ROOT)}  {out.stat().st_size/1e6:.1f} MB")


def main():
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    batch = sys.argv[1]
    dest = ROOT / "inbox" / batch
    dest.mkdir(parents=True, exist_ok=True)
    items = []
    if sys.argv[2] == "--list":
        for line in Path(sys.argv[3]).read_text().splitlines():
            if line.strip():
                parts = line.split("\t")
                items.append((file_id(parts[0]), parts[1] if len(parts) > 1 else None))
    else:
        items = [(file_id(a), None) for a in sys.argv[2:]]
    for fid, name in items:
        if name and (dest / name).exists():
            print(f"skip {name} (already downloaded)")
            continue
        fetch(fid, dest, name)


if __name__ == "__main__":
    main()

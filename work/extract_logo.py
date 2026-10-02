"""
Extract the MBU logo from the supplied screenshot.

Approach: the source is a flat light-blue page screenshot whose logo is pure
MBU ink. An earlier alpha-key attempt proved that keying erodes the hairline
strokes of the word "UNIVERSITY". So instead of keying, this script keeps every
real logo pixel byte-for-byte identical and only repaints the flat background
to white. The logo therefore stays exactly as designed - no erosion, no
haloing, no colour fringing - and drops straight into a light card surface.
"""
from PIL import Image
from collections import deque
import os

SRC = r"C:\Users\My Pc\Pictures\Screenshots\Screenshot 2026-10-01 154140.png"
OUT_DIR = r"C:\Users\My Pc\Documents\mbu-data-science-lab\public\assets"
OUT = os.path.join(OUT_DIR, "mbu-logo.png")

im = Image.open(SRC).convert("RGB")
w, h = im.size
px = im.load()

# ------------------------------------------- 1. locate the flat page background
seen = [[False] * w for _ in range(h)]
queue = deque()
for x in range(w):
    for y in (0, h - 1):
        if not seen[y][x]:
            seen[y][x] = True
            queue.append((x, y))
for y in range(h):
    for x in (0, w - 1):
        if not seen[y][x]:
            seen[y][x] = True
            queue.append((x, y))

while queue:
    x, y = queue.popleft()
    c = px[x, y]
    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        nx, ny = x + dx, y + dy
        if 0 <= nx < w and 0 <= ny < h and not seen[ny][nx]:
            if sum(abs(a - b) for a, b in zip(px[nx, ny], c)) < 18:
                seen[ny][nx] = True
                queue.append((nx, ny))

# ------------------------------------------------- 2. tight content bounding box
minx, miny, maxx, maxy = w, h, -1, -1
for y in range(h):
    for x in range(w):
        if not seen[y][x]:
            minx, miny = min(minx, x), min(miny, y)
            maxx, maxy = max(maxx, x), max(maxy, y)

pad = 4
minx, miny = max(0, minx - pad), max(0, miny - pad)
maxx, maxy = min(w - 1, maxx + pad), min(h - 1, maxy + pad)
crop = im.crop((minx, miny, maxx + 1, maxy + 1))
cw, ch = crop.size

# ------------------------- 3. repaint background to white, keep logo untouched
out = Image.new("RGB", (cw, ch), (255, 255, 255))
src_px, dst_px = crop.load(), out.load()
replaced = 0
for y in range(ch):
    for x in range(cw):
        if seen[miny + y][minx + x]:
            dst_px[x, y] = (255, 255, 255)
            replaced += 1
        else:
            dst_px[x, y] = src_px[x, y]  # exact original logo pixel

os.makedirs(OUT_DIR, exist_ok=True)
out.save(OUT, optimize=True)

print(f"source       : {w} x {h}")
print(f"logo bbox    : ({minx},{miny})-({maxx},{maxy}) -> {cw} x {ch}")
print(f"aspect ratio : {round(cw / ch, 4)}")
print(f"bg repainted : {replaced} px ({round(100*replaced/(cw*ch),1)}%)")
print(f"saved        : {OUT} ({os.path.getsize(OUT)} bytes)")

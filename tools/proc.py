import cv2, numpy as np, glob, os, sys
from PIL import Image, ImageDraw, ImageFont
fs = sorted(glob.glob('/tmp/fr/[0-9][0-9][0-9][0-9].png'))
FONT = '/home/claude/dispatch/node_modules/@fontsource/inter/files/inter-latin-700-normal.woff'

def badge_box(img):
    H, W = img.shape[:2]
    b, g, r = [img[:, :, i].astype(int) for i in range(3)]
    red = ((r > 150) & (g < 120) & (b < 140) & (r - g > 80)).astype(np.uint8)
    red[:6] = 0; red[-6:] = 0
    n, lab, st, _ = cv2.connectedComponentsWithStats(red, connectivity=4)
    mx = np.maximum(np.maximum(r, g), b)
    best = None
    for i in range(1, n):
        x, y, w, h, a = st[i]
        if a < 3 or x <= 1 or y <= 7 or x + w >= W - 1 or y + h >= H - 7: continue
        if not (0.5 < w / max(h, 1) < 2.0): continue
        if a < 0.35 * w * h: continue
        # surrounded by dark body
        x0, y0, x1, y1 = max(0, x - w // 2), max(0, y - h // 2), min(W, x + w + w // 2), min(H, y + h + h // 2)
        ring = mx[y0:y1, x0:x1].copy(); ring_mask = np.ones_like(ring, bool); ring_mask[y - y0:y - y0 + h, x - x0:x - x0 + w] = False
        if (ring[ring_mask] < 90).mean() < 0.25: continue
        # white text on its left
        tx0 = max(0, x - int(w * 5)); band = img[y:y + h, tx0:x].astype(int)
        if band.size == 0: continue
        wh = (band.min(axis=2) > 170) & (band.max(axis=2) - band.min(axis=2) < 50)
        if wh.mean() < 0.03: continue
        if best is None or a > best[4]: best = (x, y, w, h, a)
    return best

boxes = [badge_box(cv2.imread(f)) for f in fs]
print('detected', sum(b is not None for b in boxes), 'of', len(boxes))
print([i for i, b in enumerate(boxes) if b is None][:80])
np.save('/tmp/boxes.npy', np.array([b[:4] if b else (-1, -1, -1, -1) for b in boxes]))

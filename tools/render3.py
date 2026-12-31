import cv2, numpy as np, glob, json, os
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import binary_fill_holes, gaussian_filter1d
fs = sorted(glob.glob('/tmp/fr/[0-9][0-9][0-9][0-9].png')); N = len(fs)
Hs = {int(k): np.array(v) for k, v in json.load(open('/tmp/Hs.json')).items()}
RECT = np.float32([[524, 241], [776, 241], [776, 305], [524, 305]])
# smooth the projected corners within continuous runs, then rebuild homographies from corners
ks = sorted(Hs); runs = []; s = ks[0]; p = ks[0]
for k in ks[1:]:
    if k != p + 1: runs.append((s, p)); s = k
    p = k
runs.append((s, p))
C = {k: cv2.perspectiveTransform(RECT.reshape(-1, 1, 2), Hs[k]).reshape(-1, 2) for k in ks}
for a, b in runs:
    arr = np.array([C[k] for k in range(a, b + 1)])
    if len(arr) > 3: arr = gaussian_filter1d(arr, 1.0, axis=0, mode='nearest')
    for j, k in enumerate(range(a, b + 1)):
        Hs[k] = cv2.getPerspectiveTransform(RECT, arr[j].astype(np.float32))
refmask = np.load('/tmp/reflogo_mask.npy').astype(np.uint8) * 255
refmask = cv2.dilate(refmask, np.ones((7, 7), np.uint8))
# sticker in ref coordinates (4x supersampled)
SS = 4
# sticker placed exactly where the original logo was: text starts at x=530, baseline y=301, ends at x=770 (ref frame 58)
SX0, SY0, SX1, SY1 = 520, 228, 782, 322
rw, rh = (SX1 - SX0) * SS, (SY1 - SY0) * SS
probe = ImageFont.truetype('/home/claude/dispatch/node_modules/@fontsource/inter/files/inter-latin-700-normal.woff', 100)
dd = ImageDraw.Draw(Image.new('RGBA', (10, 10)))
fsize = int(100 * (240 * SS) / (dd.textlength('dispatcher', font=probe) + dd.textlength('.', font=probe)))
FONT = ImageFont.truetype('/home/claude/dispatch/node_modules/@fontsource/inter/files/inter-latin-700-normal.woff', fsize)
st = Image.new('RGBA', (rw, rh), (0, 0, 0, 0)); d = ImageDraw.Draw(st)
w1 = d.textlength('dispatcher', font=FONT)
bx, by = (530 - SX0) * SS, (301 - SY0) * SS
d.text((bx, by), 'dispatcher', font=FONT, fill=(255, 255, 255, 255), anchor='ls')
d.text((bx + w1, by), '.', font=FONT, fill=(255, 61, 31, 255), anchor='ls')
STK = np.array(st)
T = np.array([[1 / SS, 0, SX0], [0, 1 / SS, SY0], [0, 0, 1]], np.float64)
FONTP = ImageFont.truetype('/home/claude/dispatch/node_modules/@fontsource/inter/files/inter-latin-700-normal.woff', 200)
def plate_text(h):
    d = ImageDraw.Draw(Image.new('RGBA', (10, 10))); w = d.textlength('dispatcher', font=FONTP)
    im = Image.new('RGBA', (int(w) + 10, 260), (0, 0, 0, 0)); ImageDraw.Draw(im).text((5, 0), 'dispatcher', font=FONTP, fill=(22, 24, 28, 255))
    return im.crop(im.getbbox())
PT = plate_text(0)
Ps = {int(k): np.array(v) for k, v in json.load(open('/tmp/Ps.json')).items()}
PRECT = np.float32([[685, 329], [734, 329], [734, 349], [685, 349]])
pw_, ph_ = 49 * SS * 2, 20 * SS * 2
pst = Image.new('RGBA', (pw_, ph_), (0, 0, 0, 0)); pd = ImageDraw.Draw(pst)
FP = ImageFont.truetype('/home/claude/dispatch/node_modules/@fontsource/inter/files/inter-latin-700-normal.woff', int(ph_ * 0.42))
tw_ = pd.textlength('dispatcher', font=FP); pb = pd.textbbox((0, 0), 'dispatcher', font=FP)
pd.text(((pw_ - tw_) / 2, (ph_ - (pb[3] - pb[1])) / 2 - pb[1]), 'dispatcher', font=FP, fill=(22, 24, 28, 255))
PSTK = np.array(pst)
TP = np.array([[1 / (SS * 2), 0, 685], [0, 1 / (SS * 2), 329], [0, 0, 1]], np.float64)
os.makedirs('/tmp/out', exist_ok=True)
for i, f in enumerate(fs):
    img = cv2.imread(f); H, W = img.shape[:2]
    b, g, r = [img[:, :, k].astype(int) for k in range(3)]
    mn = np.minimum(np.minimum(r, g), b); mx = np.maximum(np.maximum(r, g), b)
    whiteish = (mn > 105) & (mx - mn < 70); redish = (r > 120) & (r - g > 60)
    mask = np.zeros((H, W), np.uint8)
    Hm = Hs.get(i)
    if Hm is not None:
        wm = cv2.warpPerspective(refmask, Hm, (W, H), flags=cv2.INTER_NEAREST)
        quad = np.zeros((H, W), np.uint8)
        big = np.float32([[RECT[0, 0] - 10, RECT[0, 1] - 8], [RECT[1, 0] + 10, RECT[1, 1] - 8], [RECT[2, 0] + 10, RECT[2, 1] + 8], [RECT[3, 0] - 10, RECT[3, 1] + 8]])
        q = cv2.perspectiveTransform(big.reshape(-1, 1, 2), Hm).reshape(-1, 2)
        cv2.fillConvexPoly(quad, q.astype(np.int32), 255)
        bm = np.pad(mx < 100, ((0, 0), (0, 3)), constant_values=True)
        body = cv2.dilate(binary_fill_holes(bm)[:, :W].astype(np.uint8), np.ones((7, 7), np.uint8)) > 0
        mask[(wm > 0) | ((quad > 0) & (whiteish | redish) & body)] = 255
    else:
        red = ((r > 150) & (r - g > 80)).astype(np.uint8)
        n, lab, stt, _ = cv2.connectedComponentsWithStats(red, connectivity=4)
        for j in range(1, n):
            x, y, w, h, a = stt[j]
            if a > 300 or x <= 1 or y <= 10 or x + w >= W - 1 or y + h >= H - 10: continue
            xa, ya, xb, yb = max(0, x - w), max(0, y - h), min(W, x + 2 * w), min(H, y + 2 * h)
            if (mx[ya:yb, xa:xb] < 90).mean() < 0.3: continue
            mask[lab == j] = 255
            tx0 = max(0, x - 6 * w); mask[y:y + h, tx0:x][whiteish[y:y + h, tx0:x]] = 255
    if mask.any():
        mask = cv2.dilate(mask, np.ones((3, 3), np.uint8), iterations=1)
        ring = cv2.dilate(mask, np.ones((15, 15), np.uint8)) & ~mask
        around = img[ring > 0]; dark = around[around.max(axis=1) < 80]
        if len(dark): img[mask > 0] = np.median(dark, axis=0)
        img = cv2.inpaint(img, mask, 3, cv2.INPAINT_TELEA)
    if Hm is not None:
        # remove any red tint left where the badge was: the door is black
        qd = cv2.dilate(quad, np.ones((9, 9), np.uint8)) > 0
        gry = cv2.cvtColor(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY), cv2.COLOR_GRAY2BGR)
        bodyq = qd & body
        img[bodyq] = (np.minimum(gry[bodyq].astype(int), 60)).astype(np.uint8)
        M = Hm @ T
        warped = cv2.warpPerspective(STK, M, (W, H), flags=cv2.INTER_LINEAR, borderValue=(0, 0, 0, 0))
        a = warped[:, :, 3:4].astype(np.float32) / 255
        img = (img.astype(np.float32) * (1 - a) + warped[:, :, 2::-1].astype(np.float32) * a).astype(np.uint8)
    # front number plate (tracked like the door sticker)
    Pm = Ps.get(i)
    if Pm is not None:
        pq = cv2.perspectiveTransform(PRECT.reshape(-1, 1, 2), Pm).reshape(-1, 2)
        pm = np.zeros((H, W), np.uint8); cv2.fillConvexPoly(pm, pq.astype(np.int32), 255)
        pm = cv2.erode(pm, np.ones((3, 3), np.uint8))
        if pm.sum() > 255 * 20:
            col = np.percentile(img[pm > 0].reshape(-1, 3), 90, axis=0)
            img[pm > 0] = col
            Mp = Pm @ TP
            wp = cv2.warpPerspective(PSTK, Mp, (W, H), flags=cv2.INTER_LINEAR, borderValue=(0, 0, 0, 0))
            ap = wp[:, :, 3:4].astype(np.float32) / 255
            img = (img.astype(np.float32) * (1 - ap) + wp[:, :, 2::-1].astype(np.float32) * ap).astype(np.uint8)
    if Pm is None and 44 <= i <= 56:
        b2, g2, r2 = [img[:, :, k].astype(int) for k in range(3)]
        mn2 = np.minimum(np.minimum(r2, g2), b2); mx2 = np.maximum(np.maximum(r2, g2), b2)
        lw = ((mn2 > 110) & (mx2 - mn2 < 50)).astype(np.uint8); lw[:, :860] = 0; lw[:280] = 0; lw[400:] = 0
        lw = binary_fill_holes(cv2.morphologyEx(lw, cv2.MORPH_CLOSE, np.ones((5, 3), np.uint8))).astype(np.uint8)
        n, lab, stt, _ = cv2.connectedComponentsWithStats(lw)
        for j in range(1, n):
            x, y, w, h, a = stt[j]
            if 8 <= h <= 45 and 5 <= w <= 45 and a > 0.5 * w * h and y > 320:
                col = np.percentile(img[y:y + h, x:x + w].reshape(-1, 3), 90, axis=0)
                img[y:y + h, x:x + w][lab[y:y + h, x:x + w] == j] = col
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV).astype(np.float32); hh = hsv[:, :, 0]
    wgt = cv2.GaussianBlur(((hh >= 158) | (hh <= 10)).astype(np.float32), (0, 0), 1.5)
    sh = hsv.copy(); sh[:, :, 0] = (hh + 9) % 180
    A = cv2.cvtColor(hsv.astype(np.uint8), cv2.COLOR_HSV2BGR).astype(np.float32)
    Bb = cv2.cvtColor(sh.astype(np.uint8), cv2.COLOR_HSV2BGR).astype(np.float32)
    img = (A * (1 - wgt[..., None]) + Bb * wgt[..., None]).astype(np.uint8)[10:H - 10]
    cv2.imwrite(f'/tmp/out/{i:04d}.jpg', img, [cv2.IMWRITE_JPEG_QUALITY, 92])
print('ok')

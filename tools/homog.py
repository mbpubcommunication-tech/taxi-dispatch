import cv2, numpy as np, glob, json
fs = sorted(glob.glob('/tmp/fr/[0-9][0-9][0-9][0-9].png'))
REF = 58
ref = cv2.imread(fs[REF]); H, W = ref.shape[:2]
b, g, r = [ref[:, :, k].astype(int) for k in range(3)]
mn = np.minimum(np.minimum(r, g), b); mx = np.maximum(np.maximum(r, g), b)
# logo pixels in the reference frame (text + badge) inside the known region
rx0, ry0, rx1, ry1 = 515, 240, 800, 300
reg = np.zeros((H, W), bool); reg[ry0:ry1, rx0:rx1] = True
logo = reg & (((mn > 150) & (mx - mn < 60)) | ((r > 140) & (r - g > 70)))
ys, xs = np.where(logo)
print('ref logo bbox', xs.min(), ys.min(), xs.max(), ys.max())
cv2.imwrite('/tmp/frd/reflogo.png', ref[ys.min()-10:ys.max()+10, xs.min()-10:xs.max()+10])
np.save('/tmp/reflogo_mask.npy', logo)
sift = cv2.SIFT_create(nfeatures=3000)
gref = cv2.cvtColor(ref, cv2.COLOR_BGR2GRAY)
m0 = np.zeros((H, W), np.uint8); m0[ys.min()-6:ys.max()+6, xs.min()-6:xs.max()+6] = 255
kr, dr = sift.detectAndCompute(gref, m0)
print('ref keypoints', len(kr))
bf = cv2.BFMatcher()
out = {}
for i, f in enumerate(fs):
    if not (i < 100 or i >= 280): continue
    img = cv2.imread(f); gg = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    scale = 1.0
    best = None
    for up in (1.0, 2.0, 3.0):
        gu = cv2.resize(gg, None, fx=up, fy=up, interpolation=cv2.INTER_CUBIC) if up > 1 else gg
        k2, d2 = sift.detectAndCompute(gu, None)
        if d2 is None or len(k2) < 8: continue
        ms = bf.knnMatch(dr, d2, k=2)
        good = [m for m, n in (p for p in ms if len(p) == 2) if m.distance < 0.75 * n.distance]
        if len(good) < 10: continue
        src = np.float32([kr[m.queryIdx].pt for m in good]); dst = np.float32([k2[m.trainIdx].pt for m in good]) / up
        Hm, inl = cv2.findHomography(src, dst, cv2.RANSAC, 3.0 / up + 1.0)
        if Hm is None: continue
        ni = int(inl.sum())
        if best is None or ni > best[1]: best = (Hm, ni)
        if ni >= 25: break
    if best and best[1] >= 10:
        out[i] = (best[0].tolist(), best[1])
    if i % 20 == 0: print(i, best[1] if best else None, flush=True)
json.dump(out, open('/tmp/homog.json', 'w'))
print('frames with H:', len(out))

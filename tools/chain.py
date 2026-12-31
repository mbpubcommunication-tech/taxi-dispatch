import cv2, numpy as np, glob, json
fs = sorted(glob.glob('/tmp/fr/[0-9][0-9][0-9][0-9].png'))
N = len(fs)
direct = {int(k): (np.array(v[0]), v[1]) for k, v in json.load(open('/tmp/homog.json')).items()}
RECT = np.float32([[524, 241], [776, 241], [776, 305], [524, 305]])  # ref-frame logo rectangle (frame 58)
sift = cv2.SIFT_create(nfeatures=4000)
gray = {}
def G(i):
    if i not in gray: gray[i] = cv2.cvtColor(cv2.imread(fs[i]), cv2.COLOR_BGR2GRAY)
    return gray[i]
def proj(Hm, pts=RECT): return cv2.perspectiveTransform(pts.reshape(-1, 1, 2), Hm).reshape(-1, 2)
def pair(a, b, Ha):
    """homography from frame a to frame b, using features around the logo quad in a"""
    q = proj(Ha); H_, W_ = G(a).shape
    c = q.mean(0); half = (q.max(0) - q.min(0)) * 1.6 + 30
    m = np.zeros((H_, W_), np.uint8)
    x0, y0 = np.maximum(0, (c - half).astype(int)); x1, y1 = np.minimum([W_, H_], (c + half).astype(int))
    m[y0:y1, x0:x1] = 255
    ka, da = sift.detectAndCompute(G(a), m); kb, db = sift.detectAndCompute(G(b), None)
    if da is None or db is None or len(ka) < 8: return None
    ms = cv2.BFMatcher().knnMatch(da, db, k=2)
    good = [p[0] for p in ms if len(p) == 2 and p[0].distance < 0.75 * p[1].distance]
    if len(good) < 8: return None
    s = np.float32([ka[g.queryIdx].pt for g in good]); d = np.float32([kb[g.trainIdx].pt for g in good])
    Hm, inl = cv2.findHomography(s, d, cv2.RANSAC, 2.0)
    return Hm if Hm is not None and inl.sum() >= 8 else None
Hs = {}
for k, (Hm, ni) in direct.items():
    if ni >= 20: Hs[k] = Hm
anchor = min(k for k in Hs if k >= 40)
print('anchor', anchor)
# backward 0..anchor
for i in range(anchor - 1, -1, -1):
    if i in Hs: continue
    p = pair(i + 1, i, Hs[i + 1])
    if p is None: print('lost back at', i); break
    Hs[i] = p @ Hs[i + 1]
# fill gaps in 40..79 and forward to exit
last = max(k for k in Hs if k < 100)
for i in range(anchor + 1, 100):
    if i in Hs: continue
    if i - 1 not in Hs: break
    p = pair(i - 1, i, Hs[i - 1])
    if p is None: print('lost fwd at', i); break
    q = proj(p @ Hs[i - 1])
    if q[:, 0].min() > 1060: break
    Hs[i] = p @ Hs[i - 1]
# ending: last frame = first frame pose
Hs[N - 1] = Hs[0]
for i in range(N - 2, 250, -1):
    p = pair(i + 1, i, Hs[i + 1])
    if p is None: print('lost end at', i); break
    q = proj(p @ Hs[i + 1])
    Hs[i] = p @ Hs[i + 1]
    if (q[:, 0].max() - q[:, 0].min()) < 18: break
json.dump({k: v.tolist() for k, v in Hs.items()}, open('/tmp/Hs.json', 'w'))
print('frames:', len(Hs), sorted(Hs)[:3], sorted(Hs)[-3:])
# corners table
print([ (i, proj(Hs[i]).round().astype(int).tolist()[0]) for i in (0, 20, 40, 60, 79, 300, 340, 376) if i in Hs])

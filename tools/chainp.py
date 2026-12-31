import cv2, numpy as np, glob, json
fs = sorted(glob.glob('/tmp/fr/[0-9][0-9][0-9][0-9].png'))
N = len(fs)
direct = {int(k): (np.array(v[0]), v[1]) for k, v in json.load(open('/tmp/homog.json')).items()}
RECT = np.float32([[685, 329], [734, 329], [734, 349], [685, 349]])  # ref-frame logo rectangle (frame 58)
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

P = {0: np.eye(3)}
for i in range(1, 75):
    p = pair(i - 1, i, P[i - 1])
    if p is None: print('plate lost at', i); break
    P[i] = p @ P[i - 1]
    q = proj(P[i])
    if q[:, 0].max() > 1055: break
P[N - 1] = np.eye(3)
for i in range(N - 2, 250, -1):
    p = pair(i + 1, i, P[i + 1])
    if p is None: print('plate lost end at', i); break
    P[i] = p @ P[i + 1]
    q = proj(P[i])
    if (q[:, 0].max() - q[:, 0].min()) < 10: break
json.dump({k: v.tolist() for k, v in P.items()}, open('/tmp/Ps.json', 'w'))
print('plate frames', len(P), max(k for k in P if k < 100), min(k for k in P if k > 100))

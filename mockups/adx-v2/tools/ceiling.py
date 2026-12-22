"""What could be had at all from these columns: a small neural network (two layers of 48), learned on Train only, stopped
where its last tenth of Train is best; every candle also learned mirrored. python3 ceiling.py M5 micro"""
import json, sys, os
import numpy as np
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../.data/research')
tf, d = sys.argv[1:3]
m = json.load(open(f'{D}/X-{tf}-{d}.json')); n, p, q = m['n'], m['signed'], m['plain']; a, b = m['train']
X = np.fromfile(f'{D}/X-{tf}-{d}.f32', np.float32).reshape(n, p + q); y = np.fromfile(f'{D}/y-{tf}-{d}.i8', np.int8).astype(int)
r = np.random.default_rng(1); cut = b - (b - a) // 10; idx = np.arange(a, cut - 2000, max(1, (cut - a) // 200_000)); hold = np.arange(cut, b, max(1, (b - cut) // 30_000))
sg = np.concatenate([-np.ones(p, np.float32), np.ones(q, np.float32)]); H = 48
W = [r.normal(0, 1 / np.sqrt(p + q), (p + q, H)), np.zeros(H), r.normal(0, 1 / np.sqrt(H), (H, H)), np.zeros(H), np.zeros((H, 3)), np.zeros(3)]; W = [w.astype(np.float32) for w in W]
M = [np.zeros_like(w) for w in W]; V = [np.zeros_like(w) for w in W]
def fwd(x):
    h = np.maximum(0, x @ W[0] + W[1]); g = np.maximum(0, h @ W[2] + W[3]); z = g @ W[4] + W[5]; z -= z.max(1, keepdims=True); e = np.exp(z); return h, g, e / e.sum(1, keepdims=True)
def net(x):
    P = fwd(x)[2]; Q = fwd(x * sg)[2]; return (P[:, 2] - P[:, 0] + Q[:, 0] - Q[:, 2]) / 2
best, keep, t, E = 9, None, 0, 10
for e in range(E):
    r.shuffle(idx)
    for s in range(0, len(idx), 512):
        j = idx[s:s + 512]; f = r.random() < .5; x = X[j] * sg if f else X[j]; k = (-y[j] if f else y[j]) + 1
        h, g, P = fwd(x); G = P.copy(); G[np.arange(len(j)), k] -= 1; G /= len(j)
        dg = (G @ W[4].T) * (g > 0); dh = (dg @ W[2].T) * (h > 0); gr = [x.T @ dh, dh.sum(0), h.T @ dg, dg.sum(0), g.T @ G, G.sum(0)]; t += 1; lr = 2e-3 * (1 - e / E)
        for i in range(6):
            gg = gr[i] + 1e-4 * W[i]; M[i] = .9 * M[i] + .1 * gg; V[i] = .999 * V[i] + .001 * gg * gg; W[i] = W[i] - lr * (M[i] / (1 - .9 ** t)) / (np.sqrt(V[i] / (1 - .999 ** t)) + 1e-8)
    l = np.mean((net(X[hold]) - y[hold]) ** 2)
    if l < best: best, keep = l, [w.copy() for w in W]
W = keep; out = np.concatenate([net(X[i:i + 50000]) for i in range(0, n, 50000)]).astype(np.float32); out.tofile(f'{D}/net-{tf}-{d}.f32'); print(tf, d, 'best', round(float(best), 4))

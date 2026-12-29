"""
python3 -I mockups/footprint-mtf/tools/research.py DIR : what the eight running candles (M1 to H4) can and cannot say, on Binance's public BTCUSDT 1-second candles of 2025 → ../data/research.json, ../data/usual.json.
DIR holds BTCUSDT-1s-2025-MM.zip (data.binance.vision/data/spot/monthly/klines/BTCUSDT/1s/), about 930 MB. Read every 30 seconds. January to June is where the usual sizes come from; July to December only checks.
Nothing of 2026 is read here: 14 July to 30 November 2026 is kept for the one final test of step 2 (December 2026 is not: the pictures' moments were chosen there, find.mjs).
"""
import sys, io, json, zipfile, pathlib, numpy as np; from multiprocessing import Pool
DIR, OUT = pathlib.Path(sys.argv[1]), pathlib.Path(__file__).resolve().parent.parent / 'data'
N = ['M1', 'M3', 'M5', 'M15', 'M30', 'H1', 'H2', 'H4']; TF = np.array([60, 180, 300, 900, 1800, 3600, 7200, 14400]); AGE = [.05, .1, .2, .35, .5, .7, .9]

def seconds(m):
    """A month's complete grid of seconds: high, low, close, volume, bought. A second without a trade: flat."""
    z = zipfile.ZipFile(DIR / f'BTCUSDT-1s-2025-{m:02d}.zip'); a = np.loadtxt(io.BytesIO(z.read(z.namelist()[0])), delimiter=',', usecols=(0, 2, 3, 4, 5, 9))
    s0 = int(np.datetime64(f'2025-{m:02d}-01T00:00:00', 's').astype(np.int64)); t = (a[:, 0] // 1_000_000).astype(np.int64) - s0; n = int(round((t[-1] + 1) / 86400)) * 86400
    x = np.full((5, n), np.nan); ok = (t >= 0) & (t < n); x[:, t[ok]] = a[ok, 1:].T
    i = np.where(np.isnan(x[2]), 0, np.arange(n)); np.maximum.accumulate(i, out=i); gone = np.isnan(x[3]); c = x[2][i]; x[2] = c; x[0][gone] = x[1][gone] = c[gone]; x[3][gone] = x[4][gone] = 0
    return s0, x

def read(m):
    s0, (h, l, c, v, bv) = seconds(m); n = len(c); V, B = (np.concatenate([[0], np.cumsum(a)]) for a in (v, bv)); t = np.arange(14415, n - 3600, 30); q = []
    for w in TF:
        T = t // w * w; H, L = (f.accumulate(a[:n // w * w].reshape(-1, w), 1).ravel() for f, a in ((np.maximum, h), (np.minimum, l))); q.append((V[t] - V[T], B[t] - B[T], t - T, H[t - 1], L[t - 1]))
    e = t + 300; g = np.diff(np.log(c[59::60]), prepend=np.log(c[59])); g2 = np.concatenate([[0], np.cumsum(g * g)]); i = t // 60; one = np.sqrt((g2[i] - g2[i - 240]) / 240) # the usual move of a minute, of the last 4 hours
    T = t // 900 * 900; went = np.log(c[t - 1] / c[np.maximum(T - 1, 0)]) / (one * np.sqrt(np.maximum(t - T, 60) / 60)); busy = (V[t] - V[T]) / (t - T + 1e-9) / np.maximum((V[t] - V[t - 14400]) / 14400, 1e-9)
    return np.array(q), t + s0, c[t - 1], c[t + 299], c[t + 899], 2 * (B[e] - B[t]) - (V[e] - V[t]), np.full(len(t), m <= 6), went, busy

with Pool(4) as pool: R = pool.map(read, range(1, 13), 1)
q = np.concatenate([r[0] for r in R], 2); t, now, p5, p15, flow, first, went, busy = (np.concatenate([r[i] for r in R]) for i in range(1, 9)); vol, buy, age, hi, lo = q.transpose(1, 0, 2)
lead = np.divide(2 * buy - vol, vol, out=np.zeros_like(vol), where=vol > 0)
lv, lb = np.diff(vol, axis=0, prepend=0), np.diff(buy, axis=0, prepend=0); has = lv > 1e-9; layer = np.divide(2 * lb - lv, lv, out=np.zeros_like(lv), where=has) # what a candle holds that the next smaller one does not
bins = np.array([np.digitize(age[k] / TF[k], AGE) for k in range(8)])
def usual(x, ok):
    """The usual size (rms) of a lead, by timeframe and by how far the candle is: out of the first half year."""
    U = np.array([[np.sqrt(np.mean(x[k, m] ** 2)) if (m := (bins[k] == j) & first & ok[k]).sum() > 500 else np.nan for j in range(8)] for k in range(8)]); 
    for k in range(8): bad = np.isnan(U[k]); U[k, bad] = np.interp(np.flatnonzero(bad), np.flatnonzero(~bad), U[k, ~bad])
    return U
Uc, Ul = usual(lead, vol > 0), usual(layer, has); pick = lambda U: np.take_along_axis(U, bins, 1)
z, lz = lead / pick(Uc), layer / pick(Ul) * has; S = np.clip(lz, -2.5, 2.5).sum(0) / np.sqrt(np.maximum(1, has.sum(0)))
json.dump({'made': '2025-01 to 2025-06, BTCUSDT 1s', 'tf': N, 'age': AGE, 'candle': np.round(Uc, 4).tolist(), 'layer': np.round(Ul, 4).tolist()}, open(OUT / 'usual.json', 'w'))
eff = lambda x: float((w := np.linalg.eigvalsh(np.corrcoef(x))).sum() ** 2 / (w ** 2).sum()); part = {'first half (seen)': first, 'second half (check)': ~first}
def says(s, k0=True):
    out = {}
    for n, half in part.items():
        k = half & k0 & (s != 0); hit = lambda y: round(100 * float(np.mean(np.sign(y[k & (y != 0)]) == s[k & (y != 0)])), 1); out[n] = {'of the time %': round(100 * float(k.sum() / half.sum()), 1), 'the next 5 minutes trade on that side %': hit(flow), 'price is there 5 min later %': hit(p5 - now), 'price is there 15 min later %': hit(p15 - now)}
    return out
def top(x, f=.1): thr = np.quantile(abs(x[first]), 1 - f); return says(np.sign(x), abs(x) >= thr)
def held(s, on, off):
    out, cur = np.zeros(len(s), int), 0
    for i, v in enumerate(s):
        if cur and v * cur < off: cur = 0
        if not cur and abs(v) >= on: cur = 1 if v > 0 else -1
        out[i] = cur
    return out
turns = lambda s: round(float(120 * np.mean((s[1:] != s[:-1])[np.diff(t) == 30])), 1); old = np.where(abs(lead[3]) >= .12, np.sign(lead[3]), 0)
small, big = lz[:3].sum(0) / np.sqrt(np.maximum(1, has[:3].sum(0))), lz[4:].sum(0) / np.sqrt(np.maximum(1, has[4:].sum(0))); split = (small * big < 0) & (abs(small) >= 1) & (abs(big) >= 1)
pos = (now - lo) / np.maximum(hi - lo, 1e-9); stuck = np.where((z > .8) & (pos <= .4), 1, np.where((z < -.8) & (pos >= .6), -1, 0)); three = np.where((stuck[2] == stuck[3]) & (stuck[3] == stuck[4]), -stuck[3], 0)
strong, facts, word = abs(z[3]) >= 1.2, has.sum(0), np.where(abs(S) >= 1, np.sign(S), 0); along = np.sign(z[3]) * went
rng = lambda a, b: says(np.sign(S), (abs(S) >= a) & (abs(S) < b))
json.dump({'readings': len(now), 'median lead, points of 100': dict(zip(N, np.round(100 * np.median(abs(lead), 1), 1))), 'separate facts in the eight candles': round(eff(lead), 2), 'separate facts in the eight layers': round(eff(layer), 2), 'all eight on one side %': round(100 * float(np.mean(abs(np.sign(lead).sum(0)) == 8)), 1),
  'all eight on one side': says(np.where(abs(np.sign(lead).sum(0)) == 8, np.sign(lead[0]), 0)), 'today: the M15 word': says(old), 'strongest tenth: M15 lead (today)': top(lead[3]), 'strongest tenth: sum of the eight %': top(lead.sum(0)), 'strongest tenth: sum of the eight surprises': top(z.sum(0)), 'strongest tenth: the eight layers': top(S),
  'layers, strength 0-1': rng(0, 1), 'layers, strength 1-1.5': rng(1, 1.5), 'layers, strength 1.5-2': rng(1.5, 2), 'layers, strength 2+': rng(2, 99), 'small against big: the small side': says(np.where(split, np.sign(small), 0)),
  'layers, strength 1+, by how many layers there are': {str(n): says(word, facts == n) for n in range(1, 9)}, 'strong M15 flow, price went along': says(np.sign(z[3]), strong & (along > .8)), 'strong M15 flow, price did not': says(np.sign(z[3]), strong & (along < .2)),
  'layers, strength 1+, thin market (under 0.6 of the last 4 hours)': says(word, busy < .6), 'layers, strength 1+, busy market (1.2 and more)': says(word, busy >= 1.2),
  'stuck in M5, M15 and M30 at once: against them': says(three), 'word changes an hour': {'today': turns(old), 'layers': turns(held(S, 1, 1)), 'layers, held until 0.5': turns(held(S, 1, .5))}, 'layers, held until 0.5': says(held(S, 1, .5))}, open(OUT / 'research.json', 'w'), indent=1)

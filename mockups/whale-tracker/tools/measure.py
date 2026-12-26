"""python3 -I tools/measure.py [choose | final] : PLAN.md's four questions. choose: 2025 → data/choose.json (and which pair is taken); final: 1 January to 13 July 2026, once, that pair alone → data/final.json"""
import glob, json, os, sys
import numpy as np
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); D = f'{HERE}/.data/days'; S = {'50k': 8, '100k': 10, '250k': 12}; COUNT = {'50k': 16, '100k': 17, '250k': 18}; W = (5, 15, 30); SEC = {'100k': 20, '250k': 22, '500k': 24, '1M': 26}
def load(a, b):
    X = np.concatenate([np.loadtxt(f, delimiter=',') for f in sorted(glob.glob(f'{D}/20??-??-??.csv')) if a <= f[-14:-4] <= b]); m = X[:, 0].astype(int); assert (np.diff(m) == 1).all(), 'a day is missing'
    for k in (1, 2, 3):  # (a minute without a trade: the price before)
        z = X[:, k] == 0; i = np.where(z, 0, np.arange(len(X))); np.maximum.accumulate(i, out=i); X[:, k] = np.where(z, X[i, 1], X[:, k])
    return X
def boot(day, x, n=2000):
    days, i = np.unique(day, return_inverse=True); s = np.bincount(i, x); c = np.bincount(i); r = np.random.default_rng(7).integers(0, len(days), (n, len(days))); return np.percentile(100 * s[r].sum(1) / c[r].sum(1), [2.5, 97.5]).round(1).tolist()
def rate(day, ok): return {'n': int(len(ok)), '%': round(100 * float(ok.mean()), 1), '95%': boot(day, ok.astype(float))} if len(ok) > 50 else {'n': int(len(ok))}
class Period:
    def __init__(s, a, b):
        X = s.X = load(a, b); s.cum = np.vstack([np.zeros(X.shape[1]), np.cumsum(X, 0)]); s.close = np.arange(60, len(X) - 31, 5); s.close = s.close[(X[s.close - 1, 0] % 5) == 4] if len(s.close) else s.close  # (a close: the minutes before index i)
        assert len(s.close), 'closes'; i = s.close; s.day = X[i - 1, 0].astype(int) // 1440; s.now = X[i - 1, 1]; s.then = X[i + 14, 1]
        n = len(X) // 5; hi, lo, cl = X[:n * 5, 2].reshape(n, 5).max(1), X[:n * 5, 3].reshape(n, 5).min(1), X[:n * 5, 1].reshape(n, 5)[:, 4]; tr = np.maximum(hi[1:], cl[:-1]) - np.minimum(lo[1:], cl[:-1]); tr = np.concatenate([[hi[0] - lo[0]], tr]); c = np.concatenate([[0], np.cumsum(tr)]); k = i // 5; s.atr = (c[k] - c[k - 12]) / 12  # (the 12 candles that end here)
    def sum(s, col, w, at=None): i = s.close if at is None else at; return s.cum[i, col] - s.cum[i - w, col]
    def side(s, col, w, count=None, at=None):
        b, a = s.sum(col, w, at), s.sum(col + 1, w, at); t = a + b; r = np.divide(b - a, t, out=np.zeros_like(t), where=t > 0); d = np.where(np.abs(r) >= 0.1, np.sign(r), 0); return d if count is None else np.where(s.sum(count, w, at) >= 3, d, 0)
    def signals(s, size, w):
        big, small = s.side(S[size], w, COUNT[size]), s.side(6, w); move = s.now - s.X[s.close - w - 1, 1]; went = np.where(np.abs(move) >= 0.5 * s.atr, np.sign(move), 0); return big, {'big against small': big * small < 0, 'big against price': big * went < 0, 'big with price': big * went > 0, 'big, whatever the others do': big != 0}
    def direction(s, size, w):
        big, G = s.signals(size, w); d = np.sign(s.then - s.now); return {k: {**rate(s.day[g & (d != 0)], (d == big)[g & (d != 0)]), 'share of closes %': round(100 * float(g.mean()), 1)} for k, g in G.items()}
    def lasts(s, size, w): a, b = s.side(S[size], w, COUNT[size]), s.side(S[size], w, COUNT[size], s.close + w); g = (a != 0) & (b != 0); return rate(s.day[g], (a == b)[g])
    def seconds(s, size, w): a = s.side(S[size], w, COUNT[size]); out = {}; [out.__setitem__(q, {**rate(s.day[g], (a == b)[g]), 'has a side when the orders have %': round(100 * float(g.sum() / (a != 0).sum()), 1)}) for q, col in SEC.items() for b in [s.side(col, w)] for g in [(a != 0) & (b != 0)]]; return out
    def usual(s, size, w): n = s.sum(COUNT[size], w); t = s.sum(S[size], w) + s.sum(S[size] + 1, w); a = s.sum(4, w) + s.sum(5, w); return {'orders in the window: median, 10 %, 90 %': np.percentile(n, [50, 10, 90]).tolist(), 'share of all dollars %': round(100 * float(t.sum() / a.sum()), 1)}
    def all(s, size, w): return {'direction, 15 minutes on': s.direction(size, w), 'lasts': s.lasts(size, w), 'seconds tell it': s.seconds(size, w), 'usual': s.usual(size, w)}
if sys.argv[1] == 'explain':  # 2025 alone; nothing is decided on it
    P = Period('2025-01-01', '2025-12-31'); out = {}; d = np.sign(P.then - P.now)
    for w in (5, 15):
        move = P.now - P.X[P.close - w - 1, 1]; went = np.sign(move) * (np.abs(move) >= 0.5 * P.atr); far = np.abs(move) / P.atr; big = P.side(12, w, 18); none = P.sum(18, w) == 0; ok = (went != 0) & (d != 0)
        out[f'price goes on, {w} min'] = {f'moved {a} to {b} ATR': {n: rate(P.day[g], (d == went)[g]) for n, g in {'with the big': ok & (big == went) & (far >= a) & (far < b), 'no big order at all': ok & none & (far >= a) & (far < b)}.items()} for a, b in ((0.5, 1), (1, 2), (2, 99))}
    for q, col in (('100k', 20), ('250k', 22), ('500k', 24)):
        for w in (5, 15):
            b, a = P.sum(4, w) - P.sum(col, w), P.sum(5, w) - P.sum(col + 1, w); r = (b - a) / np.maximum(b + a, 1); rest = np.where(np.abs(r) >= 0.1, np.sign(r), 0); small = P.side(6, w); g = (rest != 0) & (small != 0); big = P.side(col, w); real = P.side(10, w, 17); opp = big * rest < 0
            out[f'seconds of {q}, {w} min'] = {'the rest tells the small': rate(P.day[g], (rest == small)[g]), 'when the small have a side, the rest has one %': round(100 * float(g.sum() / (small != 0).sum()), 1), 'big seconds have a side %': round(100 * float((big != 0).mean()), 1), 'big against the rest, % of closes': round(100 * float(opp.mean()), 1), 'then the real orders (100k) are against the small too, or without a side %': round(100 * float((real * small <= 0)[opp].mean()), 1), 'really against %': round(100 * float((real * small < 0)[opp].mean()), 1)}
    json.dump(out, open(f'{HERE}/data/explain.json', 'w'), indent=1, default=float); print(json.dumps(out, indent=1)); sys.exit()
if sys.argv[1] == 'choose':
    P = Period('2025-01-01', '2025-12-31'); R = {f'{z},{w}': P.all(z, w) for z in S for w in W}; pick = {}
    for k in ('big against small', 'big against price'): pick[k] = max((p for p in R if R[p]['direction, 15 minutes on'][k]['n'] >= 2000), key=lambda p: abs(R[p]['direction, 15 minutes on'][k]['%'] - 50))
    json.dump({'days': int(len(np.unique(P.day))), 'closes': int(len(P.close)), 'chosen': pick, 'rows': R}, open(f'{HERE}/data/choose.json', 'w'), indent=1, default=float)
else:
    C = json.load(open(f'{HERE}/data/choose.json')); P = Period('2026-01-01', '2026-07-13'); R = {p: P.all(p.split(',')[0], int(p.split(',')[1])) for p in dict.fromkeys(C['chosen'].values())}
    json.dump({'days': int(len(np.unique(P.day))), 'closes': int(len(P.close)), 'chosen': C['chosen'], 'rows': R}, open(f'{HERE}/data/final.json', 'w'), indent=1, default=float)
for p, r in R.items():
    print(p, r['usual']); [print('   ', k, v) for k, v in r['direction, 15 minutes on'].items()]; print('    lasts', r['lasts']); print('    seconds', {q: (v.get('%'), v['has a side when the orders have %']) for q, v in r['seconds tell it'].items()})
if sys.argv[1] == 'choose': print(pick)

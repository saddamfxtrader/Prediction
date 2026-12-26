"""mockups/fake-breakout/tools/more.py stay6|stay12|race : the same comparison (learnt January 2024 - June 2025, compared July - December 2025; the final months are not read) with other meanings of a real break, at its close and at the closes after it -> data/more-<name>.json
stay6: the next 6 closes stay beyond; stay12: the next 12; [race] fair: the distance alone is told how large an ATR is too, as the finish is 1 ATR away. race: price goes 1 ATR beyond the level before it closes back (within 2 hours; neither: left out)."""
import sys, json, warnings, numpy as np; warnings.filterwarnings('ignore'); sys.path.insert(0, __file__.rsplit('/', 2)[0]); from lib.past import *
from sklearn.linear_model import LogisticRegression
WHAT = sys.argv[1]; FAIR = 'fair' in sys.argv; # fair: the distance alone in the race's own unit too (ATR), as the finish is 1 ATR away
knots = [0.03, 0.08, 0.15, 0.3, 0.5, 0.8, 1.2, 2.0]
def base(z): q = np.log(np.maximum(z, 0.003)); return np.stack([q] + [np.maximum(q - np.log(t), 0) for t in knots], 1)
def outcome(I):
    k, s, L, atr = I[:, 1].astype(int), I[:, 3], I[:, 5], I[:, 6]; n = 24 if WHAT == 'race' else int(WHAT[4:]); y = np.full(len(k), np.nan); done = np.zeros(len(k), bool); done |= k + n >= K
    if WHAT != 'race': return np.where(done, np.nan, np.min([s * (c[np.minimum(k + j, K - 1)] - L) > 0 for j in range(1, n + 1)], 0).astype(float))
    y[(s * (c[k] - L) >= atr) & ~done] = -1; done |= y == -1 # already there: nothing to ask
    for j in range(1, n + 1):
        q = np.minimum(k + j, K - 1); far = np.where(s > 0, h[q] - L, L - l[q]) >= atr; back = s * (c[q] - L) <= 0; y[~done & far] = 1; y[~done & ~far & back] = 0; done |= far | back
    return np.where(y == -1, np.nan, y)
out = {}
for ages in ((0,), (1, 2, 3, 4, 5)):
    Xa, _, Ia = table(breaks(range(0, 18)), ages); Xb, _, Ib = table(breaks(range(18, 24)), ages); ya, yb = outcome(Ia), outcome(Ib); m = ~np.isnan(ya); Xa, ya = Xa[m], ya[m]; m = ~np.isnan(yb) & (Ib[:, 2] == 1); Xb, yb, Ib = Xb[m], yb[m], Ib[m]
    iz, ia = NAMES['A z'], NAMES['A age']; mu, sd = Xa.mean(0), Xa.std(0) + 1e-9; Z = lambda X: np.clip((X - mu) / sd, -4, 4); P = {}; late = len(ages) > 1
    if FAIR: NAMES['A in ATR'] = NAMES['B calm or wild']
    for name in ('A', 'AB', 'ABC', 'ABCD'):
        cols = sorted({i for q, i in NAMES.items() if q[0] in name and i != iz and (late or i != ia)}); G = lambda X: np.concatenate([base(X[:, iz])] + ([base(X[:, iz] * np.exp(X[:, NAMES['B calm or wild']]))] if FAIR else []) + [Z(X)[:, cols]] + ([Z(X)[:, [ia]] * base(X[:, iz])[:, :1]] if late else []), 1); lo = LogisticRegression(C=0.05, max_iter=3000).fit(G(Xa), ya); P[name] = lo.predict_proba(G(Xb))[:, 1]
        if name == 'ABC': w = lo.coef_[0][(len(knots) + 1) * (1 + FAIR):]; top = ', '.join(f'{sorted(q for q in NAMES if q != 'A in ATR')[cols[j]]} {w[j]:+.2f}' for j in np.argsort(-np.abs(w[:len(cols)]))[:8])
    day = (Ib[:, 0] // 288).astype(int); days = np.unique(day); at = np.searchsorted(days, day); n = np.bincount(at); pick = np.random.default_rng(3).integers(0, len(days), (1000, len(days))); sums = lambda v: np.bincount(at, v, len(days))[pick].sum(1); res = {}
    for q in ('AB', 'ABC', 'ABCD'):
        gain = (P['A'] - yb) ** 2 - (P[q] - yb) ** 2; b = np.sort(sums(gain) / sums(np.ones(len(yb)))); lg = lambda p: np.log(p / (1 - p)); e = lg(P[q]) - lg(P['A']); t1, t2 = np.quantile(e, [1 / 3, 2 / 3]); r = yb - P['A']; hi, lo_ = (e >= t2).astype(float), (e <= t1).astype(float); t = np.sort(sums(r * hi) / sums(hi) - sums(r * lo_) / sums(lo_))
        res[q] = {'better by': [round(float(v), 5) for v in (gain.mean(), b[24], b[974])], 'thirds': [round(100 * float(v), 1) for v in (r[hi > 0].mean() - r[lo_ > 0].mean(), t[24], t[974])]}
    out['at the break' if not late else 'at the five closes after it'] = {'learnt from': len(ya), 'compared on': len(yb), 'real %': round(100 * float(yb.mean()), 1), **res}; print(WHAT, ages, len(ya), len(yb), f'real {yb.mean():.3f}', '\n  ', '\n   '.join(f'{q}: {v}' for q, v in res.items()), '\n   weights:', top)
json.dump(out, open(HERE / f'data/more-{WHAT}{"-fair" if FAIR else ""}.json', 'w'), indent=1)

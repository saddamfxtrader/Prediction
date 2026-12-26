"""
The test of PLAN.md on the 5-second bars of tools/days.py. The same reading as the app's: the Expected Move's size at the last M5 close (src/analyzers/expectedMove.js, its numbers read out of that very file), the running candle's own bars, the last M1 candles.
python3 -I tools/measure.py choose : 2025 alone -> data/choose.json | learn : the numbers, on all of 2025 -> data/model.json | final : 1 January to 13 July 2026, once -> data/final.json
"""
import sys, os, re, json, datetime as dt, numpy as np
from zoneinfo import ZoneInfo
HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); LEFT = np.array([240, 180, 120, 60, 30, 10]); GRID = np.array([290, 270, 240, 210, 180, 150, 120, 90, 60, 45, 30, 20, 10, 5]) # (looked at; learnt on)
BINS = [50, 60, 70, 80, 90, 100.001]; M5 = 300
src = open(os.path.join(HERE, '../../src/analyzers/expectedMove.js')).read(); nums = lambda k: np.array([float(x) for x in re.search(k + r': Object\.freeze\(\[([^\]]*)\]', src).group(1).replace('DAY', '288').split(',') if x.strip()])
W, G, CLOCK = nums('windows').astype(int), nums('weights'), nums('clock'); FLOOR = float(re.search(r'floor: ([\d.e-]+)', src).group(1))
def load(a, b):
    a, b = dt.date.fromisoformat(a), dt.date.fromisoformat(b); days = [str(a + dt.timedelta(i)) for i in range((b - a).days + 1)]
    return int(dt.datetime(a.year, a.month, a.day, tzinfo=dt.timezone.utc).timestamp()), np.concatenate([np.load(os.path.join(HERE, '.data/days', d + '.npy')) for d in days]).astype(float) / 100
def tail(x, w): s = np.concatenate([[0], np.cumsum(x)]); out = np.full(len(x), np.nan); out[w - 1:] = (s[w:] - s[:-w]) / w; return out
def features(a, b, shift=0):
    """One row for each candle and each time left: what is known then, and what came."""
    t0, B = load(a, b); B = B[shift // 5:]; B = B[:len(B) // 60 * 60]; t0 += shift; n = len(B) // 60; C = B.reshape(n, 60, 4); o, hi, lo, c = C[:, 0, 0], C[:, :, 1].max(1), C[:, :, 2].min(1), C[:, 59, 3]; T = t0 + M5 * np.arange(n)
    ny = ZoneInfo('America/New_York'); hours = {h: dt.datetime.fromtimestamp(h * 3600, ny) for h in np.unique(T // 3600)}; clock = np.array([CLOCK[(q := hours[h]).hour + (24 if q.weekday() > 4 else 0)] for h in T // 3600])
    park = np.log(hi / lo) ** 2 / (4 * np.log(2)); size = clock + sum(g * np.log(np.sqrt(tail(park, w)) + FLOOR) for w, g in zip(W, G)); size = np.exp(np.concatenate([[np.nan], size[:-1] - clock[:-1] + clock[1:]])) # at the last close, for this candle's hour
    m1 = B.reshape(-1, 12, 4); mp = np.log(m1[:, :, 1].max(1) / m1[:, :, 2].min(1)) ** 2 / (4 * np.log(2)); last5 = tail(mp, 5)
    cs = np.cumsum(np.log(B[:, 3].reshape(n, 60) / np.column_stack([o, C[:, :-1, 3]])) ** 2, 1); rows = []
    for left in GRID:
        k = (M5 - left) // 5; now = C[:, k - 1, 3]; whole = np.arange(n) * 5 + (M5 - left) // 60 - 1 # the last finished M1 candle then
        rows.append(np.column_stack([np.arange(n), np.full(n, left), T, o, now, c, size, np.sqrt(cs[:, k - 1] / k * 60), np.sqrt(last5[np.maximum(whole, 0)] * 5), np.log(C[:, :k, 1].max(1) / C[:, :k, 2].min(1)), new(B, n, k)]))
    R = np.concatenate(rows); return R[np.isfinite(R[:, 6]) & (R[:, 0] >= 288)]
def new(B, n, k):
    """The price five minutes after the moment (a new trade's end), or nan."""
    i = np.arange(n) * 60 + k - 1 + 60; out = np.full(n, np.nan); ok = i < len(B); out[ok] = B[i[ok], 3]; return out
N = dict(i=0, left=1, T=2, open=3, now=4, close=5, size=6, own=7, m1=8, range=9, new=10)
def design(R, kind):
    """The columns of the smooth curve: g = the chance's logit, in ln z and ln of the time left."""
    r = np.abs(np.log(R[:, N['now']] / R[:, N['open']])); left = R[:, N['left']] / M5; size = np.log(R[:, N['size']]); own = np.log(R[:, N['own']] + 2e-5); m1 = np.log(R[:, N['m1']] + 2e-5)
    if 'dollars' in kind: size = np.full(len(R), -6.5)
    lz = np.log(np.maximum(r, 1e-7)) - size - 0.5 * np.log(left); q = np.log(left); return r, lz, q, own - size, m1 - size
def fit(R, kind, y):
    """logit P = exp(a polynomial): Newton steps on the likelihood, by least squares (Gauss-Newton)."""
    X = cols(R, kind); w = np.zeros(X.shape[1]); w[0], w[1] = -0.2, 1
    def loss(w): g = np.exp(np.clip(X @ w, -20, 3.2)); return float(np.mean(np.logaddexp(0, -g) * y + np.logaddexp(0, g) * (1 - y)))
    was = loss(w)
    for _ in range(80):
        u = X @ w; g = np.exp(np.clip(u, -20, 3.2)); p = 1 / (1 + np.exp(-g)); J = X * (g * (u < 3.2))[:, None]; v = p * (1 - p); step = np.linalg.solve((J * v[:, None]).T @ J + 1e-3 * np.eye(len(w)), J.T @ (y - p)); a = 1.0
        while a > 1e-6 and loss(w + a * step) > was: a /= 2 # (never a step that makes it worse)
        now = loss(w + a * step); w = w + a * step; done = was - now < 1e-10; was = now
        if done: break
    return w
def cols(R, kind):
    r, lz, q, own, m1 = design(R, kind); L = np.clip(lz, -4, 2.2); one = np.ones(len(R)); X = [one, L, L * L, L ** 3, q, q * q, q * L]
    if '+' in kind: X += [q ** 3, q * q * L, q * L * L]
    if '++' in kind: X += [q ** 4, q ** 3 * L, q * q * L * L, q * L ** 3]
    if 'B' in kind or 'C' in kind: X += [own, own * own, own * q]
    if 'C' in kind: X += [m1, m1 * q]
    return np.column_stack(X)
def chance(R, kind, w): return 1 / (1 + np.exp(-np.exp(np.clip(cols(R, kind) @ w, -20, 3.2))))
def usable(R): return R[(R[:, N['now']] != R[:, N['open']]) & (R[:, N['close']] != R[:, N['open']])]
def held(R): return ((R[:, N['now']] > R[:, N['open']]) == (R[:, N['close']] > R[:, N['open']])).astype(float)
def shown(p): return np.clip(np.rint(100 * p), 50, 99)
def table(p, y, left):
    out = []
    for L in LEFT:
        for lo, hi in zip(BINS, BINS[1:]):
            m = (left == L) & (p >= lo) & (p < hi)
            if m.sum(): out.append(dict(left=int(L), said=[lo, round(hi)], n=int(m.sum()), mean=round(float(p[m].mean()), 2), held=round(100 * float(y[m].mean()), 2)))
    return out
def off(t): t = [x for x in t if x['n'] >= 500]; return round(max(abs(x['mean'] - x['held']) for x in t), 2), round(sum(x['n'] * abs(x['mean'] - x['held']) for x in t) / sum(x['n'] for x in t), 2)
if __name__ == '__main__':
    out = {}
    if sys.argv[1] == 'choose':
        A = features('2025-01-01', '2025-12-31'); R = usable(A); y = held(R); day = R[:, N['T']] // 86400; cut = dt.datetime(2025, 9, 1, tzinfo=dt.timezone.utc).timestamp() // 86400; tr, te = day < cut, day >= cut
        six = np.isin(A[:, N['left']], LEFT); out['readings'] = int(six.sum()); out['left out: at the open now, or closed there'] = int(six.sum() - np.isin(R[:, N['left']], LEFT).sum())
        for k in ('dollars', 'dollars+', 'A', 'A+', 'A++', 'B', 'B+', 'B++', 'C+'):
            w = fit(R[tr], k, y[tr]); p = chance(R[te], k, w); t = table(100 * p, y[te], R[te][:, N['left']]); six = np.isin(R[te][:, N['left']], LEFT); out[k] = dict(brier=round(float(np.mean((p - y[te])[six] ** 2)), 5), worst_and_mean=off(t), numbers=len(w)); print(k, out[k]); worst = sorted((x for x in t if x['n'] >= 500), key=lambda x: -abs(x['mean'] - x['held']))[:3]; print('   ', worst)
        side = np.array([y[tr & (R[:, N['left']] == L)].mean() for L in LEFT]); out['the side holds, whatever the distance'] = dict(zip(map(str, LEFT), (100 * side).round(1))); print(out['the side holds, whatever the distance'])
        json.dump(out, open(os.path.join(HERE, 'data/choose.json'), 'w'), indent=1)
    if sys.argv[1] == 'learn':
        R = usable(features('2025-01-01', '2025-12-31')); y = held(R); json.dump({k: list(fit(R, k, y)) for k in ('A++', 'dollars++')}, open(os.path.join(HERE, 'data/model.json'), 'w'), indent=1)
    if sys.argv[1] == 'final':
        M = {k: np.array(v) for k, v in json.load(open(os.path.join(HERE, 'data/model.json'))).items()}; A = features('2025-12-30', '2026-07-13'); A = A[(A[:, N['T']] >= dt.datetime(2026, 1, 1, tzinfo=dt.timezone.utc).timestamp()) & np.isin(A[:, N['left']], LEFT)]
        R = usable(A); y = held(R); left = R[:, N['left']]; p = shown(chance(R, 'A++', M['A++'])); base = shown(chance(R, 'dollars++', M['dollars++'])); T = R[:, N['T']]; day = (T // 86400).astype(int); day -= day.min(); rng = np.random.default_rng(1)
        t = table(p, y, left); worst, mean = off(t); gap = lambda m: round(float(p[m].mean() - 100 * y[m].mean()), 2)
        def band(v, m): # the mean of v over the readings m, its 95 % range by whole days
            s, n = np.bincount(day[m], v[m], day.max() + 1), np.bincount(day[m], minlength=day.max() + 1); q = rng.integers(0, len(s), (2000, len(s))); b = s[q].sum(1) / n[q].sum(1); return [round(float(x), 5) for x in (v[m].mean(), *np.quantile(b, (.025, .975)))]
        every = np.ones(len(R), bool); d2 = (base / 100 - y) ** 2 - (p / 100 - y) ** 2; third = np.quantile(R[:, N['size']], (1 / 3, 2 / 3)); g = np.digitize(R[:, N['size']], third); month = np.array([dt.datetime.fromtimestamp(x, dt.timezone.utc).month for x in T]); up = R[:, N['now']] > R[:, N['open']]
        out = {'candles': len(np.unique(T)), 'readings': len(A), 'left out: at the open now, or closed there': len(A) - len(R), 'table': t, 'worst': worst, 'mean': mean, 'brier': round(float(np.mean((p / 100 - y) ** 2)), 5), 'brier of the distance in dollars': round(float(np.mean((base / 100 - y) ** 2)), 5), 'better by, 95 %': band(d2, every),
            'calm, usual, wild': [gap(g == i) for i in range(3)], 'months': {int(m): gap(month == m) for m in np.unique(month)}, 'up, down': [gap(up), gap(~up)], 'holds, whatever the distance': {int(L): round(100 * float(y[left == L].mean()), 1) for L in LEFT}}
        calm = {n: [round(float(x), 2) for x in off(table(p[g == i], y[g == i], left[g == i]))] for i, n in enumerate(('calm', 'usual', 'wild'))}; out['worst and mean box: calm, usual, wild'] = calm
        new = R[:, N['new']]; ok = np.isfinite(new) & (new != R[:, N['now']]); w = ((new > R[:, N['now']]) == up) * 100.0; out['a NEW five minutes, begun when it says 80 or more: same side'] = {'all': band(w, ok & (p >= 80)), **{int(L): band(w, ok & (p >= 80) & (left == L)) for L in LEFT}}; out['their number'] = int((ok & (p >= 80)).sum())
        t0, B = load('2026-01-01', '2026-07-13'); C = B.reshape(-1, 60, 4); s = np.sign(C[:, :, 3] - C[:, :1, 0]); turns = np.array([np.count_nonzero(np.diff(x[x != 0])) for x in s]); out['turns of the side in one candle: mean, half have at most, none'] = [round(float(turns.mean()), 1), int(np.median(turns)), round(100 * float((turns == 0).mean()), 1)]
        out['pass'] = {'1 true %': bool(worst <= 3 and mean < 1.5), '2 better than dollars': bool(out['better by, 95 %'][1] > 0), '3 calm and wild': bool(max(map(abs, out['calm, usual, wild'])) <= 2), '4 months, up, down': bool(max(map(abs, [*out['months'].values(), *out['up, down']])) <= 2)}
        json.dump(out, open(os.path.join(HERE, 'data/final.json'), 'w'), indent=1); print(json.dumps({k: v for k, v in out.items() if k != 'table'}, indent=1))
        for L in LEFT: print(L, *(f"{x['said'][0]}-{x['said'][1]}: {x['mean']:.1f}->{x['held']:.1f} ({x['n']})" for x in t if x['left'] == L), sep='  ')
    if sys.argv[1] == 'moments': # every 5 seconds of December 2025 and January 2026: what the engine says, for the pictures (tools/moments.mjs) and for tools/parity.mjs
        w = np.array(json.load(open(os.path.join(HERE, 'data/model.json')))['A++']); GRID = np.arange(290, 9, -10); R = usable(features('2025-12-05', '2026-01-31')); p = shown(chance(R, 'A++', w)); up = R[:, N['now']] > R[:, N['open']]
        json.dump([[int(r[2] + M5 - r[1]), int(r[1]), r[3], r[4], r[6], int(q), 1 if u else -1] for r, q, u in zip(R, p, up)][::23], open(os.path.join(HERE, '.data/said.json'), 'w'))

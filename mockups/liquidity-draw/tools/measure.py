"""
The test of PLAN.md on the 5-second bars of ../close-odds/tools/days.py (Binance's archive of 1-second candles). A pool: a swing high (low) of M15 (the app's own rule, src/analyzers/levels.js swingsOf: two candles lower on each side)
of the last DAYS days that price has not been at since. The nearest above and the nearest below: which one does price reach first? Said: the distance to the other one, as a share of both.
python3 -I tools/measure.py choose : 2025 -> data/choose.json | said : for tools/parity.mjs | final : 1 January to 13 July 2026, once -> data/final.json
"""
import sys, os, json, datetime as dt, numpy as np
HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); FROM = os.path.join(HERE, '../close-odds/.data/days'); DAYS = 5; KEEP = DAYS * 96; WAIT = 288; BINS = np.arange(0, 101, 10)
def load(a, b):
    a, b = dt.date.fromisoformat(a), dt.date.fromisoformat(b); days = [str(a + dt.timedelta(i)) for i in range((b - a).days + 1)]
    return int(dt.datetime(a.year, a.month, a.day, tzinfo=dt.timezone.utc).timestamp()), np.concatenate([np.load(os.path.join(FROM, d + '.npy')) for d in days]).astype(float) / 100
def moments(a, b, shift=0):
    """One row for each M5 candle: at its close (shift: so many seconds later, on the price then), the two pools and what came first."""
    t0, S = load(a, b); n = len(S) // 60; S = S[:n * 60]; H5 = S[:, 1].reshape(n, 60).max(1); L5 = S[:, 2].reshape(n, 60).min(1); m = n // 3; h, l = H5[:m * 3].reshape(m, 3).max(1), L5[:m * 3].reshape(m, 3).min(1)
    j = np.arange(2, m - 2); top = np.zeros(m, bool); low = np.zeros(m, bool); top[j] = (h[j] > h[j - 1]) & (h[j] > h[j - 2]) & (h[j] >= h[j + 1]) & (h[j] >= h[j + 2]); low[j] = (l[j] < l[j - 1]) & (l[j] < l[j - 2]) & (l[j] <= l[j + 1]) & (l[j] <= l[j + 2])
    ups, downs, rows, k = [], [], [], shift // 5
    for i in range(n - 1): # i: the M5 candle that has just closed
        ups = [x for x in ups if x[0] > H5[i]]; downs = [x for x in downs if x[0] < L5[i]]
        if i % 3 == 2:
            q = i // 3 - 2 # the M15 candle whose two after it have closed now
            if q >= 0 and top[q] and h[q] > H5[3 * q + 3:i + 1].max(): ups.append((h[q], q))
            if q >= 0 and low[q] and l[q] < L5[3 * q + 3:i + 1].min(): downs.append((l[q], q))
            ups = [x for x in ups if x[1] > i // 3 - KEEP]; downs = [x for x in downs if x[1] > i // 3 - KEEP]
        if i < KEEP * 3 + 12: continue
        now = (i + 1) * 60 + k; p = S[now - 1, 3]; U, D = ups, downs
        if k: hi, lo = S[(i + 1) * 60:now, 1].max(), S[(i + 1) * 60:now, 2].min(); U = [x for x in U if x[0] > hi]; D = [x for x in D if x[0] < lo]
        u, d = min(U)[0] if U else np.nan, max(D)[0] if D else np.nan; came, after = 0, np.nan
        if U and D:
            rest = S[now:(i + 2) * 60]; way = first(rest, u, d) # the rest of this candle
            if way is None:
                A = (H5[i + 2:i + 2 + WAIT] >= u) | (L5[i + 2:i + 2 + WAIT] <= d); x = int(A.argmax()) if A.any() else -1
                if x >= 0: at = (i + 2 + x) * 60; way = first(S[at:at + 60], u, d); base = at - now
            else: base = 0
            if way: came, after = way[0], 5 * (base + way[1] + 1)
        nxt = S[now + 59, 3] if now + 59 < len(S) else np.nan; back = max(0, now - 720); rows.append((t0 + now * 5, p, u, d, came, after, nxt, p - S[back, 0], len(U), len(D)))
    return np.array(rows)
def first(S, u, d):
    """Which is reached first in these bars: (1 up, -1 down, 2 both in one bar; the bar) or None."""
    a, b = S[:, 1] >= u, S[:, 2] <= d; x = a | b
    if not x.any(): return None
    k = int(x.argmax()); return (2 if a[k] and b[k] else 1 if a[k] else -1), k
N = dict(t=0, p=1, u=2, d=3, came=4, after=5, next=6, hour=7)
def said(R): du, dl = np.log(R[:, 2] / R[:, 1]), np.log(R[:, 1] / R[:, 3]); return 100 * dl / (du + dl)
def bands(R):
    day = (R[:, 0] // 86400).astype(int); day -= day.min(); rng = np.random.default_rng(1); q = rng.integers(0, day.max() + 1, (2000, day.max() + 1))
    def band(v, m): s, n = np.bincount(day[m], v[m], day.max() + 1), np.bincount(day[m], minlength=day.max() + 1); b = s[q].sum(1) / np.maximum(1, n[q].sum(1)); return [round(float(x), 2) for x in (v[m].mean(), *np.quantile(b, (.025, .975)))]
    return band
def judge(A):
    out = {'moments': len(A), 'no pool above': int(np.isnan(A[:, 2]).sum()), 'no pool below': int(np.isnan(A[:, 3]).sum())}; R = A[np.isfinite(A[:, 2]) & np.isfinite(A[:, 3])]
    out['with both'] = len(R); out['neither within a day'] = int((R[:, 4] == 0).sum()); out['both in the same five seconds'] = int((R[:, 4] == 2).sum()); R = R[np.abs(R[:, 4]) == 1]; s = said(R); up = R[:, 4] == 1; band = bands(R); v = up * 100.0; every = np.ones(len(R), bool)
    big = np.where(s >= 50, s, 100 - s); won = np.where(s >= 50, up, ~up) * 100.0; t = [] # what is shown: the likelier side
    for lo in (50, 60, 70, 80, 90): m = (big >= lo) & (big < lo + 10.001 if lo == 90 else big < lo + 10); t.append(dict(said=[lo, lo + 10], n=int(m.sum()), mean=round(float(big[m].mean()), 2), came=band(won, m)))
    out['table'] = t; out['worst'] = round(max(abs(x['mean'] - x['came'][0]) for x in t), 2); out['mean'] = round(sum(x['n'] * abs(x['mean'] - x['came'][0]) for x in t) / len(R), 2)
    out['up, down'] = [dict(n=int(m.sum()), said=round(float(big[m].mean()), 2), came=band(won, m)) for m in (s >= 50, s < 50)]
    wide = np.log(R[:, 2] / R[:, 3]); g = np.digitize(wide, np.quantile(wide, (1 / 3, 2 / 3))); out['pools near, usual, far'] = [round(float(big[g == i].mean() - won[g == i].mean()), 2) for i in range(3)]
    mo = np.array([dt.datetime.fromtimestamp(x, dt.timezone.utc).month for x in R[:, 0]]); out['months'] = {int(k): [round(float(big[mo == k].mean() - won[mo == k].mean()), 2), round((band(won, mo == k)[2] - band(won, mo == k)[1]) / 2, 1)] for k in np.unique(mo)}
    out['brier'] = round(float(np.mean((s / 100 - up) ** 2)), 5); out['minutes to the first: quarter, half, three quarters'] = [round(float(x) / 60, 1) for x in np.quantile(R[:, 5], (.25, .5, .75))]
    out['reached within 5, 15, 30, 60 min, of all'] = [round(100 * float((R[:, 5] <= 60 * k).sum()) / out['with both'], 1) for k in (5, 15, 30, 60)]
    nx = np.isfinite(R[:, 6]) & (R[:, 6] != R[:, 1]); w = ((R[:, 6] > R[:, 1]) == (s >= 50)) * 100.0; out['a NEW five minutes to the side it says'] = {f'{k} or more': [*band(w, nx & (big >= k)), int((nx & (big >= k)).sum())] for k in (50, 70, 80, 90)}
    return out, R, s, up
def pull(a, b):
    """A pool at a distance against a price as far off on the other side with no pool up to there: how often the pool is reached first."""
    t0, S = load(a, b); A = moments(a, b); R = A[np.isfinite(A[:, 2]) & np.isfinite(A[:, 3])]; n = len(S) // 60; H5 = S[:n * 60, 1].reshape(n, 60).max(1); L5 = S[:n * 60, 2].reshape(n, 60).min(1); rows = []
    for r in R:
        du, dl = r[2] - r[1], r[1] - r[3]; s = 1 if du < dl else -1; d = min(du, dl)
        if max(du, dl) < 1.25 * d or d < 1e-4 * r[1]: continue
        i = int(r[0] - t0) // 300; u, w = r[1] + d, r[1] - d; X = (H5[i:i + WAIT] >= u) | (L5[i:i + WAIT] <= w)
        if not X.any(): continue
        k = i + int(X.argmax()); f = first(S[k * 60:k * 60 + 60], u, w)
        if f and f[0] != 2: rows.append((r[0], f[0] == s))
    P = np.array(rows, float); band = bands(P); return [*band(P[:, 1] * 100, np.ones(len(P), bool)), len(P)]
if __name__ == '__main__':
    if sys.argv[1] == 'said': # every 7th M5 close (and 2:30 into the next candle) of December 2025 and January 2026: the pools and the chance, and the M5 candles, for tools/parity.mjs
        a, b = '2025-12-01', '2026-01-31'; t0, S = load(a, b); n = len(S) // 60; C = S[:n * 60].reshape(n, 60, 4); K = np.column_stack([t0 + 300 * np.arange(n), C[:, 0, 0], C[:, :, 1].max(1), C[:, :, 2].min(1), C[:, -1, 3]]); out = []
        for k in (0, 150):
            A = moments(a, b, k)[::7]; s = np.where(np.isfinite(A[:, 2]) & np.isfinite(A[:, 3]), said(A), -1)
            for r, x in zip(A, s): i = int((r[0] - k - t0) // 300); part = S[i * 60:i * 60 + k // 5]; out.append([int(r[0]), k, r[1], None if np.isnan(r[2]) else r[2], None if np.isnan(r[3]) else r[3], None if x < 0 else round(float(x), 6), *(([float(part[:, 1].max()), float(part[:, 2].min())]) if k else [])])
        json.dump({'candles': K.tolist(), 'said': out}, open(os.path.join(HERE, '.data/said.json'), 'w')); print(len(out)); sys.exit()
    a, b = ('2025-01-01', '2025-12-31') if sys.argv[1] == 'choose' else ('2025-12-26', '2026-07-13'); at = dt.datetime(2026, 1, 1, tzinfo=dt.timezone.utc).timestamp() if sys.argv[1] == 'final' else 0
    from concurrent.futures import ProcessPoolExecutor
    with ProcessPoolExecutor(3) as ex: f, g, q = ex.submit(moments, a, b), ex.submit(moments, a, b, 150), ex.submit(pull, a, b); A, B, P = f.result(), g.result(), q.result()
    A, B = A[A[:, 0] > at], B[B[:, 0] > at]; out, R, s, up = judge(A); mid = judge(B)[0]; out['inside a candle, 2:30 after its opening'] = {k: mid[k] for k in ('moments', 'table', 'worst', 'mean')}; out['a pool first, against a price as far with none'] = P
    if sys.argv[1] == 'choose': # does the last hour's move add anything?
        x = np.log(s / (100 - s)).clip(-7, 7); z = R[:, 7] / (R[:, 2] - R[:, 3]); half = R[:, 0] < dt.datetime(2025, 9, 1, tzinfo=dt.timezone.utc).timestamp(); X = np.column_stack([np.ones(len(x)), x, z]); w = np.array([0, 1., 0])
        for _ in range(25): p = 1 / (1 + np.exp(-X[half] @ w)); w = w + np.linalg.solve((X[half] * (p * (1 - p))[:, None]).T @ X[half], X[half].T @ (up[half] - p))
        p = 1 / (1 + np.exp(-X[~half] @ w)); out['learnt on January to August, September to December: Brier of the distances alone, with the last hour'] = [round(float(np.mean((s[~half] / 100 - up[~half]) ** 2)), 5), round(float(np.mean((p - up[~half]) ** 2)), 5), [round(float(v), 3) for v in w]]
    if sys.argv[1] == 'final':
        ud = max(abs(x['said'] - x['came'][0]) for x in out['up, down']); m = out['inside a candle, 2:30 after its opening']
        out['pass'] = {'1 true %': bool(out['worst'] <= 3 and out['mean'] < 1.5), '2 near, usual, far': bool(max(map(abs, out['pools near, usual, far'])) <= 2), '3 up, down, months': bool(ud <= 3 and max(abs(v[0]) for v in out['months'].values()) <= 5), '4 inside a candle': bool(m['worst'] <= 3 and m['mean'] < 1.5)}
    json.dump(out, open(os.path.join(HERE, 'data', sys.argv[1] + '.json'), 'w'), indent=1, ensure_ascii=False); print(json.dumps(out, ensure_ascii=False, indent=None).replace(', "', ',\n "'))

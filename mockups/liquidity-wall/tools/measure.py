"""python3 -I tools/measure.py choose | final : the four questions of PLAN.md on the days of .data/day (tools/days.sh). choose: November and December 2025, all nine (K, A), → data/choose.json; final: the chosen one alone, once, on
every second day of 1 January to 13 July 2026 → data/final.json. One process a day, four at a time."""
import glob, json, os, sys
from multiprocessing import Pool
import numpy as np
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); N, S, STEP = 150, 6, 10.0  # steps a side, readings a minute, dollars a step
KS, AS = (30, 60, 120), (1, 10, 30)

def day(job):
    f, pairs = job; a = np.fromfile(f, '<f4').reshape(-1, 3 + 2 * N).astype(np.float64); mid, lo, hi = a[:, 0], a[:, 1], a[:, 2]; ok = mid > 0; T = len(mid); last = np.maximum.accumulate(np.where(ok, np.arange(T), 0)); m = mid[last]
    base = np.floor(mid / STEP).astype(int); bars = m[: T // 30 * 30].reshape(-1, 30); rng = bars.max(1) - bars.min(1)  # M5 from the middle price
    amount = lambda t, side, step: (a[t, 3 + base[t] - step] if side < 0 else a[t, 3 + N + step - base[t]]) if ok[t] and 0 <= (base[t] - step if side < 0 else step - base[t]) < N else (0.0 if ok[t] else np.nan)
    def median(t, side): n = max(5, int(mid[t] * 0.01 / STEP)); x = a[t, 3:3 + N] if side < 0 else a[t, 3 + N:]; return np.median(x[1:n + 1])
    def follow(t, side, step, atr):  # a step of the book from now on: touched within 30 minutes? then back or through?
        edge = (step + 1) * STEP if side < 0 else step * STEP; end = min(T, t + 1 + 180); w = slice(t + 1, end); hit = np.flatnonzero(ok[w] & ((lo[w] <= edge) if side < 0 else (hi[w] >= edge)))
        if not len(hit): return None, None, None
        k = t + 1 + hit[0]; e2 = min(T, k + 181); d = (m[k:e2] - edge) * side; thro, back = np.flatnonzero(d >= 0.5 * atr), np.flatnonzero(d <= -0.5 * atr); th, bk = (thro[0] if len(thro) else 1e9), (back[0] if len(back) else 1e9); return k, (None if th == bk else bool(bk < th)), k - t
    out = {p: {'walls': [], 'dir': [], 'looks': 0, 'shown': 0} for p in pairs}
    for q in range(14, T // 30 - 6):
        t = q * 30 - 1  # the last reading of the M5 candle that has just closed
        if not ok[t] or rng[q - 14:q].min() <= 0: continue
        atr = rng[q - 14:q].mean(); med = {s: median(t, s) for s in (-1, 1)}
        if min(med.values()) <= 0: continue
        for p in pairs:
            K, A = p; o = out[p]; o['looks'] += 1; far = {}
            for s in (-1, 1):
                r0, r1 = 0.5 * atr, 3 * atr; j = np.arange(N); step = base[t] + s * j; edge = (step + 1) * STEP if s < 0 else step * STEP; dist = (edge - mid[t]) * s; x = a[t, 3:3 + N] if s < 0 else a[t, 3 + N:]; cand = np.flatnonzero((x >= K * med[s]) & (dist >= r0) & (dist <= r1))
                stood = [c for c in cand if all(not (amount(u, s, step[c]) < K / 2 * med[s]) for u in range(t - 6 * A, t, 6) if u >= 0)]
                far[s] = (stood, step, x, dist)
            if far[-1][0] or far[1][0]: o['shown'] += 1
            big = {s: max((far[s][2][c] for c in far[s][0]), default=0.0) for s in (-1, 1)}
            if big[-1] != big[1] and t + 90 < T and ok[t + 90] and mid[t + 90] != mid[t]: o['dir'].append(bool((mid[t + 90] > mid[t]) == (big[-1] > big[1])))  # away from the larger wall?
            for s in (-1, 1):
                if not far[s][0]: continue
                stood, step, x, dist = far[s]; c = min(stood, key=lambda i: dist[i]); k, back, wait = follow(t, s, int(step[c]), atr); left = None
                if k is not None and k - 2 > t: left = float(amount(k - 2, s, int(step[c])) / x[c])
                # the other side, as far away, without a wall there
                e = mid[t] - s * dist[c]; ms = int(np.round(e / STEP)) - (s > 0); there = amount(t, -s, ms); mirror = None
                if there < K / 2 * med[-s]: mk, mb, _ = follow(t, -s, ms, atr); mirror = (mk is not None, mb)
                o['walls'].append((k is not None, back, left, mirror, float(x[c]), float(dist[c] / atr)))
    return os.path.basename(f)[:10], out

def interval(num, den, rs=np.random.default_rng(7)):  # by whole days
    num, den = np.array(num, float), np.array(den, float); n = len(num); i = rs.integers(0, n, (2000, n)); return num[i].sum(1) / np.maximum(den[i].sum(1), 1)
def summary(days, p):
    W = [d[p]['walls'] for _, d in days]; r = {'days': len(days), 'looks': sum(d[p]['looks'] for _, d in days), 'a wall is shown %': 100 * sum(d[p]['shown'] for _, d in days) / sum(d[p]['looks'] for _, d in days)}
    left = [[x[2] >= 0.5 for x in w if x[2] is not None] for w in W]; b = interval([sum(x) for x in left], [len(x) for x in left]); r['stands'] = {'touched': sum(map(len, left)), '%': 100 * sum(map(sum, left)) / max(1, sum(map(len, left))), '95%': list(np.percentile(100 * b, [2.5, 97.5]))}
    def pair(pick_w, pick_m):
        w = [[pick_w(x) for x in d if pick_w(x) is not None and x[3] is not None] for d in W]; m = [[pick_m(x) for x in d if x[3] is not None and pick_m(x) is not None] for d in W]; n = len(W); i = np.random.default_rng(7).integers(0, n, (2000, n)); g = lambda L: (np.array([sum(x) for x in L], float), np.array([len(x) for x in L], float)); (a, an), (c, cn) = g(w), g(m)
        diff = 100 * (a[i].sum(1) / np.maximum(an[i].sum(1), 1) - c[i].sum(1) / np.maximum(cn[i].sum(1), 1)); return {'walls': int(an.sum()), 'wall %': 100 * a.sum() / max(1, an.sum()), 'others': int(cn.sum()), 'other %': 100 * c.sum() / max(1, cn.sum()), 'difference': 100 * a.sum() / max(1, an.sum()) - 100 * c.sum() / max(1, cn.sum()), '95%': list(np.percentile(diff, [2.5, 97.5]))}
    r['holds'] = pair(lambda x: x[1] if x[0] else None, lambda x: x[3][1] if x[3][0] else None); r['reached'] = pair(lambda x: x[0], lambda x: x[3][0])
    D = [d[p]['dir'] for _, d in days]; b = interval([sum(x) for x in D], [len(x) for x in D]); r['away from the larger'] = {'n': sum(map(len, D)), '%': 100 * sum(map(sum, D)) / max(1, sum(map(len, D))), '95%': list(np.percentile(100 * b, [2.5, 97.5]))}
    x = [y[4] for w in W for y in w]; r['BTC in a wall, 5 50 95 %'] = list(np.percentile(x, [5, 50, 95])) if x else None; return r
def verdict(r): h, t, d = r['holds'], r['reached'], r['away from the larger']; return {'stands': r['stands']['%'] >= 67, 'holds': h['difference'] >= 5 and h['95%'][0] > 0, 'pulls or pushes': abs(t['difference']) >= 5 and t['95%'][0] * t['95%'][1] > 0, 'direction': (d['%'] >= 53 and d['95%'][0] > 50) or (d['%'] <= 47 and d['95%'][1] < 50)}
rd = lambda o: {k: rd(v) for k, v in o.items()} if isinstance(o, dict) else [rd(v) for v in o] if isinstance(o, list) else bool(o) if isinstance(o, np.bool_) else round(float(o), 2) if isinstance(o, (float, np.floating)) else o
if __name__ == '__main__':
    what = sys.argv[1]; F = sorted(glob.glob(f"{HERE}/.data/day/{'2025' if what == 'choose' else '2026'}-*.bin")); done = f'{HERE}/data/{what}.json'
    if what == 'final':
        if os.path.exists(done): sys.exit('looked at already, once')
        assert len(F) == 97 and max(F)[-14:-4] <= '2026-07-13', (len(F), F[-1]); chosen = tuple(json.load(open(f'{HERE}/data/choose.json'))['chosen']); pairs = [chosen, (60, 1), (30, 1), (30, 30)]
    else: assert len(F) == 61, len(F); pairs = [(k, a) for k in KS for a in AS]
    with Pool(4) as P: days = P.map(day, [(f, pairs) for f in F], 1)
    R = {f'{k},{a}': summary(days, (k, a)) for k, a in pairs}; [r.update(passes=verdict(r)) for r in R.values()]
    if what == 'final': R = {k: r if k == f'{chosen[0]},{chosen[1]}' else {x: r[x] for x in ('days', 'looks', 'a wall is shown %', 'stands')} for k, r in R.items()}  # (the others: question 1 alone)
    out = {'rows': rd(R)}
    if what == 'choose': fit = [p for p in pairs if R[f'{p[0]},{p[1]}']['stands']['touched'] >= 200]; out['chosen'] = list(max(fit, key=lambda p: R[f'{p[0]},{p[1]}']['holds']['difference']))
    json.dump(out, open(done, 'w'), indent=1)
    for k, r in out['rows'].items():
        if 'holds' not in r: print(k.ljust(7), r); continue
        h, t, d = r['holds'], r['reached'], r['away from the larger']; print(k.ljust(7), f"shown {r['a wall is shown %']}% | stands {r['stands']['%']}% of {r['stands']['touched']} | holds {h['wall %']} v {h['other %']} ({h['walls']}) diff {h['difference']} {h['95%']} | reached {t['wall %']} v {t['other %']} diff {t['difference']} {t['95%']} | away {d['%']}% of {d['n']} {d['95%']} | {r['BTC in a wall, 5 50 95 %']}")
    print('chosen', out.get('chosen'))

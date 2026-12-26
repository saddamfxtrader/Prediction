"""python3 -I tools/walls.py find | <moment.json> : the walls of a day of .data/day at a moment, by the rule the mockups draw (30 times the median, 1 % near; `old` once it has stood 30 minutes), for the pictures alone.
find: prints moments with walls near the price; else reads [{id, at (ms)}] and writes .data/walls.json: {id: {walls: [{p0, p1, side, btc, old, age}], ended: [{…, how, ago}], book: [[p, btc] …], grid: {t0, steps, …}}}."""
import glob, json, os, sys
import numpy as np
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); N, K, AGE = 150, 30, 30
def load(d): a = np.fromfile(f'{HERE}/.data/day/{d}.bin', '<f4').reshape(-1, 303).astype(float); return a
def table(a):  # the readings of each full minute: amounts by absolute step, by side
    M = a[5::6]; mid = M[:, 0]; base = np.floor(mid / 10).astype(int); lo, hi = int(base[mid > 0].min()) - N, int(base.max()) + N; B, A = np.zeros((len(M), hi - lo + 1)), np.zeros((len(M), hi - lo + 1)); mb, ma = np.zeros(len(M)), np.zeros(len(M))
    for i, r in enumerate(M):
        if mid[i] <= 0: continue
        b, s = r[3:153], r[153:]; B[i, base[i] - lo - np.arange(N)] = b; A[i, base[i] - lo + np.arange(N)] = s; n = max(5, int(mid[i] * 0.01 / 10)); mb[i], ma[i] = np.median(b[1:n + 1]), np.median(s[1:n + 1])
    return mid, lo, {-1: (B, mb), 1: (A, ma)}
def atr(a, i): m = a[: (i + 1) * 6, 0]; m = m[m > 0]; e = (i + 1) // 5 * 30; b = np.array([a[e - 30 * (k + 1):e - 30 * k, 0] for k in range(14)]); return float((b.max(1) - b.min(1)).mean())
def aged(X, med, i, j):
    n = 0
    while n < 600 and i - n - 1 >= 0 and X[i - n - 1, j] >= K / 2 * med[i]: n += 1
    return n
def at(a, tab, i, reach=3.0):
    mid, lo, S = tab; r = atr(a, i); W = []; E = []
    for s, (X, med) in S.items():
        for j in np.flatnonzero(X[i] >= K * med[i]) if med[i] > 0 else []:
            p0 = (lo + j) * 10; edge = p0 + 10 if s < 0 else p0; d = (edge - mid[i]) * s
            if d >= 0 and d <= reach * r: W.append({'p0': p0, 'p1': p0 + 10, 'side': s, 'btc': round(float(X[i, j]), 1), 'age': aged(X, med, i, j), 'far': round(d / r, 2)})
        for back in range(1, 16):  # old walls that ended in the last 15 minutes
            u = i - back
            for j in np.flatnonzero((X[u] >= K * med[u]) & (X[u + 1:i + 1].max(0) < X[u] / 2)):
                g = aged(X, med, u, j); p0 = (lo + j) * 10; edge = p0 + 10 if s < 0 else p0
                if g >= AGE and abs(edge - mid[i]) <= reach * r:
                    w = a[u * 6: (u + 2) * 6 + 6]; hit = (w[:, 1][w[:, 1] > 0].min() <= edge) if s < 0 else (w[:, 2].max() >= edge); E.append({'p0': p0, 'p1': p0 + 10, 'side': s, 'btc': round(float(X[u, j]), 1), 'age': g, 'how': 'met' if hit else 'pulled', 'ago': back})
    return r, sorted(W, key=lambda w: w['far']), E
if __name__ == '__main__':
    if sys.argv[1] == 'find':
        for f in sorted(glob.glob(f'{HERE}/.data/day/2026-0[67]-*.bin')):
            d = os.path.basename(f)[:10]; a = load(d); tab = table(a)
            for i in range(200, 1435, 7):
                r, W, E = at(a, tab, i); O = [w for w in W if w['age'] >= AGE and w['far'] >= 0.3]
                if (len({w['side'] for w in O}) == 2) or any(e['how'] == 'pulled' for e in E): print(d, f'{(i + 1) // 60:02d}:{(i + 1) % 60:02d}', round(tab[0][i]), 'atr', round(r), 'old', [(w['p0'], w['side'], w['btc'], w['age'], w['far']) for w in O], 'new', sum(w['age'] < AGE for w in W), 'ended', [(e['p0'], e['btc'], e['how'], e['ago']) for e in E])
    else:
        out = {}
        for m in json.load(open(sys.argv[1])):
            d = m['at'][:10]; i = int(m['at'][11:13]) * 60 + int(m['at'][14:16]) - 1; a = load(d); tab = table(a); mid, lo, S = tab; r, W, E = at(a, tab, i)
            g0 = max(0, (i + 1) // 5 * 5 - 60 * 5); rows = []; base = int(mid[i] // 10); js = [j for j in range(max(0, base - lo - 110), min(S[1][0].shape[1], base - lo + 111))]
            for c in range(g0, i + 1, 5): e = min(c + 4, i); rows.append([[ (lo + j) * 10, s, round(float(S[s][0][e, j] / max(S[s][1][e], 1e-9)))] for s in (-1, 1) for j in js if S[s][0][e, j] >= 15 * S[s][1][e] > 0])
            out[m['id']] = {'t0': g0, 'atr': r, 'mid': float(mid[i]), 'walls': W, 'ended': E, 'book': [[(lo + j) * 10, s, round(float(S[s][0][i, j]), 2)] for s in (-1, 1) for j in js if S[s][0][i, j] > 0], 'grid': rows, 'median': [float(S[-1][1][i]), float(S[1][1][i])]}
        json.dump(out, open(f'{HERE}/.data/walls.json', 'w'), default=float); print({k: (len(v['walls']), len(v['ended'])) for k, v in out.items()})

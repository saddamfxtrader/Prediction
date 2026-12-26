"""
python3 -I mockups/touch/tools/final.py : the plan's test, run once: at the app's own key level (../footprint/tools/levels.mjs: .data/levels.json), at every M1 close of 1 February to 13 July 2026 when the last
M1 candle does not touch it: the chance said against how often it was touched in the next 30 minutes -> data/final.json
"""
import sys, json, pathlib, numpy as np; HERE = pathlib.Path(__file__).resolve().parent.parent; sys.argv = ['x', 'none']; sys.path.insert(0, str(HERE / 'tools')); from learn import *
MODEL = json.load(open(HERE / 'data/model.json')); LV = json.load(open(HERE.parent / 'footprint/.data/levels.json')); h = 30; up, dn = ahead(h); end = minute(2026, 7, 14)
rows = [(T // 60000 - t0 + m, p) for T, p, *_ in LV if p is not None for m in range(5)]; i = np.array([r[0] for r in rows]); P = np.array([r[1] for r in rows]); ok = i <= end - h; i, P = i[ok], P[ok]
away = ~((L[i - 1] <= P) & (H[i - 1] >= P)); touching = 1 - away.mean(); i, P = i[away], P[away]; d = np.log(P / C[i - 1]); D = np.abs(d); hit = np.where(d > 0, up[i] >= D - 1e-12, dn[i] >= D - 1e-12)
say = np.clip(chance(D / size_at(i), MODEL['move']['30']), 0.01, 0.99); atr = np.clip(chance(D / units['atr'](i), MODEL['atr']['30']), 0.01, 0.99); day = (i + t0) // 1440
pc = lambda v: round(float(100 * v), 1); part = lambda m: {'cases': int(m.sum()), 'said': pc(say[m].mean()), 'touched': pc(hit[m].mean())}
boxes = {f'{k * 10}-{k * 10 + 10}': part((say >= k / 10) & (say < (k + 1) / 10 + (k == 9))) for k in range(10)}; month = np.array([dt.datetime.fromtimestamp(int(v) * 60, dt.timezone.utc).month for v in i + t0])
gain = (atr - hit) ** 2 - (say - hit) ** 2; days = np.unique(day); at = np.searchsorted(days, day); S, n = np.bincount(at, gain), np.bincount(at); rng = np.random.default_rng(7); pick = rng.integers(0, len(days), (2000, len(days))); boot = np.sort(S[pick].sum(1) / n[pick].sum(1)); base = hit.mean()
fifth = {f'{k * 20}-{k * 20 + 20}': pc(((say >= k / 5) & (say < (k + 1) / 5 + (k == 4))).mean()) for k in range(5)}; big = [v for v in boxes.values() if v['cases'] >= 1000]; miss = sum(v['cases'] * abs(v['said'] - v['touched']) for v in big) / sum(v['cases'] for v in big)
split = {**{str(m): part(month == m) for m in range(2, 8)}, 'level above': part(d > 0), 'level below': part(d < 0)}
out = {'readings': len(i), 'touching now, no reading %': pc(touching), 'touched %': pc(base), 'boxes': boxes, 'mean miss, points': round(miss, 2), 'fifths %': fifth, 'brier': {'this': round(float(((say - hit) ** 2).mean()), 5), 'distance in ATR alone': round(float(((atr - hit) ** 2).mean()), 5), 'always the mean': round(float(base * (1 - base)), 5), 'better than ATR by, 95% limits': [round(float(boot[49]), 5), round(float(boot[1949]), 5)]}, 'parts': split,
       'conditions': {'1': bool(all(abs(v['said'] - v['touched']) <= 5 for v in big) and miss < 3), '2': bool(boot[49] > 0), '3': bool(max(fifth.values()) <= 40), '4': bool(all(abs(v['said'] - v['touched']) <= 5 for v in split.values()))}}
json.dump(out, open(HERE / 'data/final.json', 'w'), indent=1); print(json.dumps(out, indent=1))

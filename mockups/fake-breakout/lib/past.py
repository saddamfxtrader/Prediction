"""Every break of a level of the app (tools/breaks.mjs) with what was known at its close and at the closes after it, and whether the next six M5 closes all stayed beyond."""
import json, pathlib, sys, datetime as dt, numpy as np
from zoneinfo import ZoneInfo
HERE = pathlib.Path(__file__).resolve().parent.parent; DATA = HERE / '.data'; T0 = int(dt.datetime(2023, 12, 1, tzinfo=dt.timezone.utc).timestamp()) // 60; NY = ZoneInfo('America/New_York'); AHEAD = 6
MOVE = json.load(open(HERE.parent / 'touch/.data/move.json'))
S, F, OI = np.load(DATA / 'spot.npy'), np.load(DATA / 'fut.npy'), np.load(DATA / 'oi.npy'); N = len(S); K = N // 5
def five(X): Y = X.reshape(-1, 5, 7); return np.stack([Y[:, 0, 0], Y[:, :, 1].max(1), Y[:, :, 2].min(1), Y[:, 4, 3], Y[:, :, 4].sum(1), Y[:, :, 5].sum(1), Y[:, :, 6].sum(1)], 1)
S5, F5 = five(S), five(F); o, h, l, c = S5[:, 0], S5[:, 1], S5[:, 2], S5[:, 3]
# the Expected Move engine's size at every M5 close (size[k]: at the close of candle k - 1), a share of the price
x = np.log(h / l) ** 2 / (4 * np.log(2)); cum = np.concatenate([[0], np.cumsum(x)]); hour = np.arange(K // 12 + 1)
def clock(T): p = dt.datetime.fromtimestamp(T * 60, dt.timezone.utc).astimezone(NY); return p.hour + (24 if p.weekday() > 4 else 0)
clocks = np.array([clock(T0 + 60 * int(k)) for k in hour]); k_ = np.arange(K + 1); size = np.array(MOVE['clock'])[clocks[k_ // 12]].astype(float)
for w, b in zip(MOVE['windows'], MOVE['weights']): v = np.full(K + 1, np.nan); v[w:] = (cum[w:] - cum[:-w]) / w; size += b * np.log(np.sqrt(v) + MOVE['floor'])
size[:288] = np.nan; size = np.exp(size)
# what is usual for this hour of the clock (workday or weekend): the mean of the last 10 such M5 candles' hours, only from before
def usual(v):
    H = v.reshape(-1, 12).mean(1); out = np.full(len(H) + 1, np.nan); past = {}
    for i in range(len(H)): g = past.setdefault(clocks[i], []); out[i] = np.mean(g[-10:]) if len(g) >= 3 else np.nan; g.append(H[i])
    return out
hv, fv, hn, fn = (usual(q) for q in (S5[:, 4], F5[:, 4], S5[:, 6], F5[:, 6]))
def breaks(months):
    """→ rows: k (index of the breaking M5 candle), L, atr, held, str, touches, sweeps, flips, born, kinds, again, side."""
    r = [x for m in months for x in json.load(open(DATA / f'breaks-{m}.json'))]; a = np.array(r, float); k = (a[:, 0] / 300_000 - T0 / 5).round().astype(int) - 1; a[:, 0] = k; side = a[:, 11]; good = (side * (c[k] - a[:, 1]) > 0) & (k + AHEAD < K); return a[good]
NAMES = {}
def table(a, ages=(0,)):
    """One row for each break and each age at which every close so far was beyond: X (columns by NAMES), y (1: the next six closes all stay beyond), info."""
    X, Y, I = [], [], []; ld = lambda q: np.log(np.maximum(q, 1e-9))
    for age in ages:
        k = a[:, 0].astype(int) + age; ok = k + AHEAD < K; b, k = a[ok], k[ok]; L, atr, s, k0 = b[:, 1], b[:, 2], b[:, 11], b[:, 0].astype(int)
        stay = np.ones(len(b), bool)
        for j in range(age + 1): stay &= s * (c[k0 + j] - L) > 0
        b, k, L, atr, s, k0 = b[stay], k[stay], L[stay], atr[stay], s[stay], k0[stay]; y = np.ones(len(b), bool)
        for j in range(1, AHEAD + 1): y &= s * (c[k + j] - L) > 0
        sz = size[k + 1]; P = c[k]; T = (k + 1) * 5; hr = k // 12; d = {}
        d['A z'] = s * np.log(P / L) / sz; d['A age'] = np.full(len(b), float(age))
        rng = np.maximum(h[k] - l[k], 1e-9); d['B body'] = s * (P - o[k]) / rng; d['B close place'] = np.where(s > 0, P - l[k], h[k] - P) / rng; d['B range'] = ld(rng / atr); d['B calm or wild'] = ld(sz * P / atr)
        far = np.where(s > 0, np.maximum.reduce([h[k0 + j] for j in range(age + 1)]) - P, P - np.minimum.reduce([l[k0 + j] for j in range(age + 1)])); d['B given back'] = far / atr
        for tag, X5, uv, un, let in (('spot', S5, hv, hn, 'B'), ('futures', F5, fv, fn, 'C')):
            d[f'{let} {tag} volume'] = ld(X5[k, 4] / uv[hr] + 0.01); d[f'{let} {tag} side'] = s * (2 * X5[k, 5] / np.maximum(X5[k, 4], 1e-9) - 1)
            v3, b3 = sum(X5[k - j, 4] for j in range(3)), sum(X5[k - j, 5] for j in range(3)); d[f'{let} {tag} side of three'] = s * (2 * b3 / np.maximum(v3, 1e-9) - 1); d[f'{let} {tag} volume of three'] = ld(v3 / 3 / uv[hr] + 0.01)
            d[f'D {tag} trades'] = ld(X5[k, 6] / un[hr] + 0.01); d[f'D {tag} size of a trade'] = ld((X5[k, 4] / np.maximum(X5[k, 6], 1)) / (uv[hr] / un[hr]))
        d['C spot less futures side'] = d['B spot side'] - d['C futures side']; d['C spot share of volume'] = d['B spot volume'] - d['C futures volume']
        d['B last minute'] = s * (S[T - 1, 3] - S[T - 1, 0]) / atr; d['B last minute side'] = s * (2 * S[T - 1, 5] / np.maximum(S[T - 1, 4], 1e-9) - 1); d['B last minute volume'] = ld(S[T - 1, 4] * 5 / uv_(hv, hr) + 0.01)
        for n, w in (('15 min', 3), ('hour', 12), ('4 hours', 48), ('day', 288)): d[f'B {n} before'] = s * np.log(P / c[k - w]) / sz / np.sqrt(w)
        box = np.array([h[i - 12:i].max() - l[i - 12:i].min() for i in k0]); d['B pressed before'] = ld(box / atr); d['B room in the day'] = np.array([(h[i - 288:i + 1].max() - p if q > 0 else p - l[i - 288:i + 1].min()) for i, p, q in zip(k, P, s)]) / atr
        d['B importance'] = b[:, 4]; d['B touches'] = np.minimum(b[:, 5], 6); d['B sweeps'] = np.minimum(b[:, 6], 3); d['B broken before'] = b[:, 10]; d['B age of the level'] = ld((k * 5 + T0 - b[:, 8] / 60_000) / 60 + 1); d['B kinds'] = b[:, 9]
        near = np.array([(np.abs(c[i - 12:i] - q) < 0.5 * r).mean() for i, q, r in zip(k0, L, atr)]); d['B time near it'] = near; d['B up or down'] = s
        d['B New York hours'] = np.isin(clocks[hr], [8, 9, 10, 11]).astype(float); d['B weekend'] = (clocks[hr] > 23).astype(float)
        prem = lambda q: np.log(F5[q, 3] / c[q]) * 1e4; d['D premium'] = s * (prem(k) - (prem(k - 12) + prem(k - 24) + prem(k - 6)) / 3); d['D premium itself'] = s * prem(k)
        g = OI[k + 1]; d['D open interest, 15 min'] = np.log(g / OI[k - 2]) * 100; d['D open interest, hour'] = np.log(g / OI[k - 11]) * 100
        names = sorted(d); NAMES.update({q: i for i, q in enumerate(names)}); X.append(np.nan_to_num(np.stack([d[q] for q in names], 1), nan=0.0, posinf=0.0, neginf=0.0)); Y.append(y); I.append(np.stack([k0, k, b[:, 3], s, np.full(len(b), age), L, atr], 1))
    return np.concatenate(X), np.concatenate(Y).astype(float), np.concatenate(I)
uv_ = lambda u, hr: u[hr]

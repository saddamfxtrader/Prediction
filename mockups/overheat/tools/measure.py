"""
Overheat. Every finished M1 candle's move (close to close) warms its own side; the warmth halves every HALF minutes; it is counted in the usual minute's move of the last USUAL minutes. One side hotter than the other by BAR or more:
said to go the OTHER way in the next five minutes. Outcome: from the price DELAY seconds after the minute's close to the price five minutes after that close.
python3 -I tools/measure.py check | choose : BTC to 13 July 2026, all looked at before -> data/choose.json | final : three coins never looked at, once -> data/final.json
Bars of 5 seconds: BTC ../close-odds/tools/days.py, the coins ../snapback/tools/days.py.
"""
import sys, os, json, datetime as dt, numpy as np
from concurrent.futures import ProcessPoolExecutor
HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); HALF, USUAL, BAR, DELAY = 3, 960, 1.0, 5; DAY = 1440
BTC = {'2025': ('2025-01-02', '2025-12-31'), '1 January to 11 February 2026': ('2026-01-01', '2026-02-11'), '12 February to 13 July 2026': ('2026-02-12', '2026-07-13')}; FRESH, SPAN = ('BNBUSDT', 'DOGEUSDT', 'ADAUSDT'), ('2026-08-14', '2026-12-20')
def load(coin, a, b):
    """Opens and closes of the 5-second bars, one day before too."""
    a, b = dt.date.fromisoformat(a), dt.date.fromisoformat(b); days = [str(a + dt.timedelta(i)) for i in range(-1, (b - a).days + 1)]
    if coin == 'BTCUSDT': assert b <= dt.date(2026, 7, 13); X = [np.load(os.path.join(HERE, '../close-odds/.data/days', d + '.npy'))[:, [0, 3]] / 100 for d in days]
    else: X = [np.load(os.path.join(HERE, '../snapback/.data', coin, d + '.npy')) for d in days]
    return np.concatenate(X).astype(float)
def heat(c, half=HALF, usual=USUAL):
    """c: closes of M1 candles. At each of them: how much hotter the up side is (below 0: the down side), in usual minutes. (The warmth of 60 minutes ago is a millionth.)"""
    r = np.r_[0, np.diff(np.log(c))]; k = .5 ** (1 / half); w = (1 - k) * k ** np.arange(60); a = np.cumsum(np.abs(r)); u = np.r_[np.full(usual, np.nan), (a[usual:] - a[:-usual]) / usual]; return np.convolve(r, w)[:len(r)] / np.where(u > 0, u, np.nan)
def rows(S, every=5, bar=BAR, half=HALF, usual=USUAL, delay=DELAY):
    """One row a time it speaks (every 5: at M5 closes; 1: at every minute): day, heat, went back, the M5 candle's part."""
    h = heat(S[11::12, 1], half, usual); n = len(h); i = np.arange(DAY - 1, n - 5); i = i[(i + 1) % every == 0]; T = (i + 1) * 12; nx = S[T + 59, 1] - S[T + delay // 5, 0]; g = (np.abs(h[i]) >= bar) & (nx != 0); return np.column_stack([i // DAY, h[i], np.sign(nx) == -np.sign(h[i]), (i + 1) % 5])[g], (n - DAY) / DAY
def band(R, seed=1):
    """% and its 95 % range by days drawn again (the coins of a day together)."""
    if not len(R): return None
    days = np.unique(R[:, 0]); j = np.searchsorted(days, R[:, 0]); d = np.random.default_rng(seed).integers(0, len(days), (4000, len(days))); w, m = np.bincount(j, R[:, 2]), np.bincount(j); b = 100 * w[d].sum(1) / m[d].sum(1); return [round(float(x), 1) for x in (100 * R[:, 2].mean(), *np.quantile(b, (.025, .975)))]
def look(coins, a, b, **k):
    L = [rows(load(s, a, b), **k) for s in coins]; R = np.concatenate([r for r, _ in L]); return {'went back': band(R), 'times': len(R), 'a day': round(len(R) / L[0][1] / len(coins), 1)}, R
def choose(v):
    S = load('BTCUSDT', *v); f = lambda **k: (lambda q: [band(q[0]), len(q[0]), round(len(q[0]) / q[1], 1)])(rows(S, **k)); out = {'as chosen': f()}
    out['usual minute over'] = {u: f(usual=u) for u in (480, 720, 960, 1440)}; out['halves in'] = {h: f(half=h) for h in (1, 2, 3, 5, 8)}; out['bar'] = {b: f(bar=b) for b in (.5, .75, 1, 1.5, 2)}; out['seconds late'] = {d: f(delay=d) for d in (0, 5, 15, 30, 60, 120)}
    R, _ = rows(S, bar=.5); q = np.abs(R[:, 1]); out['by heat'] = {f'{x} to {y}': [band(R[(q >= x) & (q < y)]), int(((q >= x) & (q < y)).sum())] for x, y in ((.5, .75), (.75, 1), (1, 1.25), (1.25, 1.5), (1.5, 2), (2, 99))}
    M, d = rows(S, every=1); out['at every minute'] = [band(M), len(M), round(len(M) / d, 1)]; out['by the minute of the M5 candle'] = {int(k): band(M[M[:, 3] == k]) for k in range(5)}; R, _ = rows(S); out['after a run up, down'] = [band(R[R[:, 1] > 0]), band(R[R[:, 1] < 0])]; return out
if __name__ == '__main__':
    if sys.argv[1] == 'check':
        c = np.full(1100, 100.0); c[1:] = 100 * np.exp(np.cumsum(np.where(np.arange(1099) % 2, 1e-4, -1e-4))); c[1099] = c[1098] * np.exp(1e-2); r = np.r_[0, np.diff(np.log(c))]; x = 0.; k = .5 ** (1 / 3)
        for q in r: x = x * k + (1 - k) * q
        print(heat(c)[-1], x / np.mean(np.abs(r[-960:]))); assert abs(heat(c)[-1] - x / np.mean(np.abs(r[-960:]))) < 1e-4; sys.exit()
    if sys.argv[1] == 'choose':
        with ProcessPoolExecutor(3) as ex: out = dict(zip(BTC, ex.map(choose, BTC.values())))
    if sys.argv[1] == 'final':
        a, _ = look(FRESH, *SPAN); m, M = look(FRESH, *SPAN, every=1); late, _ = look(FRESH, *SPAN, every=1, delay=30); each = {s: look([s], *SPAN, every=1)[0] for s in FRESH}; ends = {'after a run up': band(M[M[:, 1] > 0]), 'after a run down': band(M[M[:, 1] < 0])}
        out = {'at M5 closes': a, 'at every minute': m, '30 seconds late': late, **ends, 'each': each}; ok = lambda x: x['went back'][0] >= 53 and x['went back'][1] > 50
        out['pass'] = {'1 M5 closes': ok(a), '2 every minute': ok(m), '3 30 s late': late['went back'][1] > 50, '4 up and down': min(v[0] for v in ends.values()) >= 52, '5 each coin': min(v['went back'][0] for v in each.values()) >= 51}
    json.dump(out, open(os.path.join(HERE, 'data', sys.argv[1] + '.json'), 'w'), indent=1)
    for k, v in out.items(): print('==', k); [print('  ', a, b) for a, b in (v.items() if isinstance(v, dict) else [('', v)])]

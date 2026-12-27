"""python3 -I tools/about.py : after the test, only to describe: is a hotter one surer, how long is it hot, and how often DIP, DON'T CHASE and the five-minute call (tools/overlap.mjs) speak at the same minutes -> data/about.json"""
import json, os, sys, glob, datetime as dt, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from measure import load, heat, rows, band, HERE, BTC, SPAN
from concurrent.futures import ProcessPoolExecutor
COINS = ('ETHUSDT', 'SOLUSDT', 'XRPUSDT', 'BNBUSDT', 'DOGEUSDT', 'ADAUSDT'); LEVELS = ((1, 1.25), (1.25, 1.5), (1.5, 2), (2, 3), (3, 99))
def one(q): s, v = q; S = load(s, *v); return rows(S, every=1)[0], heat(S[11::12, 1])[1439:]
def spells(h): g = np.r_[False, np.abs(h) >= 1, False]; e = np.flatnonzero(g[1:] != g[:-1]); n = e[1::2] - e[::2]; return n, len(h) / 1440
if __name__ == '__main__':
    B = [('BTCUSDT', v) for v in BTC.values()]; C = [(s, SPAN) for s in COINS]
    with ProcessPoolExecutor(4) as ex: L = list(ex.map(one, B + C))
    out = {}
    for name, part in (('BTC, 2025 to 13 July 2026', L[:3]), ('six coins, 14 August to 20 December 2026', L[3:])):
        R = np.concatenate([np.column_stack([r[:, 0] + (400 * i if name[0] == 'B' else 0), r[:, 1:]]) for i, (r, _) in enumerate(part)]); q = np.abs(R[:, 1]); S = [spells(h) for _, h in part]; n = np.concatenate([a for a, _ in S])
        out[name] = {'by heat': {f'{a} to {b}': [band(R[(q >= a) & (q < b)]), int(((q >= a) & (q < b)).sum())] for a, b in LEVELS}, 'spells a day': round(len(n) / sum(d for _, d in S), 1), 'minutes a spell: quarter, half, three quarters, nine of ten': np.quantile(n, (.25, .5, .75, .9)).tolist(), 'hot, % of the time': round(100 * n.sum() / 1440 / sum(d for _, d in S), 1)}
    F = sorted(glob.glob(os.path.join(HERE, '.data/overlap-2026-0*-*.json')))
    if len(F) == 18:
        S = load('BTCUSDT', '2025-12-31', '2026-06-30'); h = heat(S[11::12, 1]); t0 = int(dt.datetime(2025, 12, 30, tzinfo=dt.timezone.utc).timestamp()); J = [json.load(open(f)) for f in F]; start = int(dt.datetime(2026, 1, 1, tzinfo=dt.timezone.utc).timestamp()); end = int(dt.datetime(2026, 7, 1, tzinfo=dt.timezone.utc).timestamp())
        five = {x[0] // 1000: x[1] for j in J for x in j['five']}; dips = {x[0] // 1000: (x[1] if x[2] == 'dip' else 0) for j in J for x in j['dips']}; T = np.arange(start, end, 60); T = T[T < end - 300]; k = (T - t0) // 60 - 1; H = h[k]; go = S[(T - t0) // 5 + 59, 1] - S[(T - t0) // 5 + 1, 0]; hot = np.abs(H) >= 1; side = -np.sign(H); f = np.array([five.get(int(t), 0) for t in T]); m5 = T - T % 300; d = np.array([dips.get(int(t), 9) for t in m5]); row = lambda g: {'% of the hot minutes': round(100 * g[hot].mean(), 1), 'went back': band(np.column_stack([T // 86400, H, np.sign(go) == side])[g & hot & (go != 0)]), 'minutes': int((g & hot).sum())}
        out['BTC, January to June 2026, at every hot minute'] = {'hot minutes': int(hot.sum()), 'five-minute call to the same side': {k: v for k, v in row(f == side).items() if k != 'went back'}, 'five-minute call to the other side': {k: v for k, v in row(f == -side).items() if k != 'went back'}, 'no five-minute call': row(f == 0), 'DIP to the same side': row(d == side), 'DIP to the other side': row(d == -side), "DON'T CHASE": row(d == 0), 'neither DIP nor DON\'T CHASE nor a call': row((f == 0) & (d == 9)),
            'of the five-minute calls, % at a hot minute': round(100 * hot[f != 0].mean(), 1), 'of the DIP minutes, % hot': round(100 * hot[np.isin(d, (1, -1))].mean(), 1)}
    json.dump(out, open(os.path.join(HERE, 'data/about.json'), 'w'), indent=1); print(json.dumps(out).replace('}, "', '},\n "').replace('], "', '],\n   "'))

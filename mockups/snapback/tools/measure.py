"""
The test of PLAN.md. A push: how far price went in the last 10 seconds before a moment, against the usual candle (mean |close - open| of the last 48 closed M5 candles, the one that has just closed among them). From BAR times it on: said to go back.
Outcome: from the price 5 seconds after the moment to the price 5 minutes after it. Bars of 5 seconds (tools/days.py; BTC: ../close-odds/tools/days.py).
python3 -I tools/measure.py check : by hand-made prices | btc : what had been looked at before -> data/btc.json | final : the other coins, once -> data/final.json
"""
import sys, os, json, datetime as dt, numpy as np
HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); BAR = 0.6; USUAL = 48; COINS = ('ETHUSDT', 'SOLUSDT', 'XRPUSDT'); BEFORE, AFTER = ('2026-04-01', '2026-08-06'), ('2026-08-14', '2026-12-20'); BTC = {'2025': ('2025-01-02', '2025-12-31'), '1 January to 11 February 2026': ('2026-01-01', '2026-02-11'), '12 February to 13 July 2026': ('2026-02-12', '2026-07-13')}
def load(coin, a, b):
    """Opens and closes of the 5-second bars, one day before too (for the usual candle)."""
    a, b = dt.date.fromisoformat(a), dt.date.fromisoformat(b); days = [str(a + dt.timedelta(i)) for i in range(-1, (b - a).days + 1)]
    if coin == 'BTCUSDT': assert b <= dt.date(2026, 7, 13); X = [np.load(os.path.join(HERE, '../close-odds/.data/days', d + '.npy'))[:, [0, 3]] / 100 for d in days]
    else: X = [np.load(os.path.join(HERE, '.data', coin, d + '.npy')) for d in days]
    return np.concatenate(X).astype(float)
def pushes(S, off=0, bar=BAR):
    """off: bars after a candle's opening at which the moment is (0: at the close). One row a push: day, its size (signed, in usual candles), won, the candle's colour turned by it, the moment is a M15 close too."""
    n = len(S) // 60; o, c = S[::60, 0][:n], S[59::60, 1][:n]; a = np.abs(c - o); k = np.r_[0, np.cumsum(a)]; i = np.arange(max(USUAL, 288), n - 1); T = i * 60 + off
    usual = (k[i] - k[i - USUAL]) / USUAL; e = S[T - 1, 1] - S[T - 2, 0]; nx = S[T + 59, 1] - S[T + 1, 0]; q = e / np.where(usual > 0, usual, np.inf); g = (np.abs(q) >= bar) & (nx != 0)
    was, now = S[T - 2, 0] - o[i - 1], c[i - 1] - o[i - 1]; return np.column_stack([i // 288, q, np.sign(nx) == -np.sign(e), np.sign(was) * np.sign(now) < 0, i % 3 == 0])[g], float(np.mean(np.abs(q) >= bar)), len(i)
def band(rows, at=None, seed=1):
    """% that went back and its 95 % range by days drawn again (the coins of a day together); at: rows to compare with -> the difference."""
    days = np.unique(np.r_[rows[:, 0], at[:, 0] if at is not None else []]); d = np.random.default_rng(seed).integers(0, len(days), (4000, len(days)))
    def f(r): j = np.searchsorted(days, r[:, 0]); w, m = np.bincount(j, r[:, 2], len(days)), np.bincount(j, minlength=len(days)); return 100 * r[:, 2].mean(), 100 * w[d].sum(1) / np.maximum(1, m[d].sum(1))
    p, b = f(rows)
    if at is not None: p2, b2 = f(at); p, b = p - p2, b - b2
    return [round(float(x), 1) for x in (p, *np.quantile(b, (.025, .975)))]
def look(coins, a, b):
    C, M, often, mid, out = [], [], [], [], {}
    for s in coins:
        S = load(s, a, b); r, f, n = pushes(S); m, g, _ = pushes(S, 30); C.append(r); M.append(m); often.append(f); mid.append(g)
        if len(coins) > 1: out[s] = {'went back': band(r), 'pushes': len(r)}
    C, M = np.concatenate(C), np.concatenate(M); days = n / 288; row = lambda r: {'went back': band(r), 'pushes': len(r)}
    out.update({'all': {**row(C), 'a day and coin': round(len(C) / days / len(coins), 1)}, 'in the middle of a candle': row(M), 'the close less the middle': band(C, M), 'how much oftener at the close than in the middle': round(float(np.mean(often) / np.mean(mid)), 2),
        'the push turned the colour': row(C[C[:, 3] == 1]), 'it did not': row(C[C[:, 3] == 0]), 'an M15 close too': row(C[C[:, 4] == 1])}); return out
if __name__ == '__main__':
    os.makedirs(os.path.join(HERE, 'data'), exist_ok=True)
    if sys.argv[1] == 'check': # flat candles of +1/-1; one is pushed by +2 in its last 10 seconds and the next one goes back
        S = np.full((60 * 400, 2), 100.0)
        for i in range(400): S[i * 60 + 10:i * 60 + 50, :] = 101; S[i * 60 + 50:i * 60 + 60, :] = 101
        S[::60, 0] = 100; S[350 * 60 + 58, 1] = 102; S[350 * 60 + 59] = (102, 103); S[351 * 60:352 * 60] = 103; S[351 * 60 + 30:352 * 60] = 99; r, f, n = pushes(S); print(r, n); assert len(r) == 1 and np.allclose(r[0], [351 // 288, 2 / ((47 * 1 + 3) / 48), 1, 0, 1]); sys.exit()
    if sys.argv[1] == 'btc': out = {k: look(['BTCUSDT'], *v) for k, v in BTC.items()}
    else:
        a, b = look(COINS, *BEFORE), look(COINS, *AFTER); out = {'before: ' + ' to '.join(BEFORE): a, 'after: ' + ' to '.join(AFTER): b}
        ok = lambda x: x['all']['went back'][0] >= 53 and x['all']['went back'][1] > 50; out['pass'] = {'1 it was there': ok(a), '2 it still is': ok(b), '3 it is the close': b['the close less the middle'][1] > 0}
    json.dump(out, open(os.path.join(HERE, 'data', sys.argv[1] + '.json'), 'w'), indent=1); print(json.dumps(out, indent=None).replace('}, "', '},\n "'))

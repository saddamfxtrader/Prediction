"""Is the heat (tools/heat.py) more than a plain rule? As many times a period: the last M5 candle's size against the usual one, RSI 14 of M1, RSI 3 of M5; each read to go back, its bar set so that it speaks as often as the heat does. -> data/plain.json"""
import json, os, numpy as np
from measure import load, band, HERE, COINS, BEFORE, AFTER, BTC
def rsi(c, n):
    d = np.diff(c, prepend=c[0]); u, v = np.maximum(d, 0), np.maximum(-d, 0); a, b = np.empty(len(c)), np.empty(len(c)); x = y = 0.
    for i, (p, q) in enumerate(zip(u.tolist(), v.tolist())): x += (p - x) / n; y += (q - y) / n; a[i] = x; b[i] = y
    return 100 * a / np.maximum(a + b, 1e-12) - 50
def signs(S):
    m = np.log(S[11::12, 1]); r = np.r_[0, np.diff(m)]; k = .5 ** (1 / 3); w = (1 - k) * k ** np.arange(60); f = lambda x: np.convolve(x, w)[:len(x)]; a = np.cumsum(np.abs(r)); n = len(S) // 60; i = np.arange(289, n - 1); j = i * 5 - 1
    o, c = S[::60, 0][:n], S[59::60, 1][:n]; s = np.cumsum(np.abs(c - o)); nx = S[i * 60 + 59, 1] - S[i * 60 + 1, 0]
    return {'heat': (f(np.maximum(r, 0)) - f(np.maximum(-r, 0)))[j] / np.maximum((a[j] - a[j - 1440]) / 1440, 1e-12), 'last M5 candle': (c[i - 1] - o[i - 1]) / np.maximum((s[i - 1] - s[i - 49]) / 48, 1e-12), 'RSI 14 of M1': rsi(m, 14)[j], 'RSI 3 of M5': rsi(c, 3)[i - 1]}, nx, i // 288
def look(coins, a, b):
    T = {}
    for q in coins:
        X, nx, day = signs(load(q, a, b)); m = int((np.abs(X['heat']) >= 1).sum()); hot = np.abs(X['heat']) >= 1
        for k, x in X.items():
            g = np.abs(x) >= np.sort(np.abs(x))[-m]; ok = nx != 0; T.setdefault(k, []).append(np.column_stack([day, x, np.sign(nx) == -np.sign(x), hot])[g & ok])
        for k in list(X)[1:]: x = X[k]; g = hot & (np.abs(x) < np.sort(np.abs(x))[-m]) & (nx != 0); T.setdefault('heat, where ' + k + ' is silent', []).append(np.column_stack([day, X['heat'], np.sign(nx) == -np.sign(X['heat']), hot])[g])
    return {k: {'went back': band(np.concatenate(v)), 'times': sum(map(len, v)), 'of them the heat speaks too, %': round(100 * float(np.concatenate(v)[:, 3].mean()))} for k, v in T.items()}
P = {'BTC ' + k: (['BTCUSDT'], *v) for k, v in BTC.items()} | {'ETH, SOL, XRP ' + ' to '.join(v): (COINS, *v) for v in (BEFORE, AFTER)}
if __name__ == '__main__':
    from concurrent.futures import ProcessPoolExecutor
    with ProcessPoolExecutor(4) as ex: out = dict(zip(P, [f.result() for f in [ex.submit(look, *v) for v in P.values()]]))
    json.dump(out, open(os.path.join(HERE, 'data/plain.json'), 'w'), indent=1)
    for k, v in out.items(): print(k); [print('  ', n, x) for n, x in v.items()]

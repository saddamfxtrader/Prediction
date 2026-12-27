"""
The other little-known technique of the recommendation, looked at on the same days: a self-exciting (Hawkes) heat of the one-minute moves. Each move warms its side; the warmth halves every 3 minutes; it is counted in the usual minute's move of the last day.
At a M5 close where one side is hotter than the other by 1 or more (the bar chosen on BTC, 2025 to June 2026): said to go the OTHER way. From the price 5 seconds after the close to the end of the next candle.
python3 -I tools/heat.py -> data/heat.json
"""
import json, os, numpy as np
from measure import load, band, HERE, COINS, BEFORE, AFTER, BTC
def heat(S, bar=1.0, half=3, day=1440):
    m = np.log(S[11::12, 1]); r = np.r_[0, np.diff(m)]; k = .5 ** (1 / half); w = (1 - k) * k ** np.arange(60); f = lambda x: np.convolve(x, w)[:len(x)]; a = np.cumsum(np.abs(r)); n = len(S) // 60; i = np.arange(289, n - 1); j = i * 5 - 1
    d = (f(np.maximum(r, 0)) - f(np.maximum(-r, 0)))[j] / np.maximum((a[j] - a[j - day]) / day, 1e-12); nx = S[i * 60 + 59, 1] - S[i * 60 + 1, 0]; g = (np.abs(d) >= bar) & (nx != 0); return np.column_stack([i // 288, d, np.sign(nx) == -np.sign(d)])[g], len(i) / 288
def look(coins, a, b, bar=1.0):
    R = [heat(load(s, a, b), bar) for s in coins]; A = np.concatenate([r for r, _ in R]); out = {'went back': band(A), 'times': len(A), 'a day and coin': round(len(A) / R[0][1] / len(coins), 1)}
    if len(coins) > 1: out['each'] = {s: band(r) for s, (r, _) in zip(coins, R)}
    return out
out = {**{'BTC ' + k: look(['BTCUSDT'], *v) for k, v in BTC.items()}, 'ETH, SOL, XRP ' + ' to '.join(BEFORE): look(COINS, *BEFORE), 'ETH, SOL, XRP ' + ' to '.join(AFTER): look(COINS, *AFTER)}
json.dump(out, open(os.path.join(HERE, 'data/heat.json'), 'w'), indent=1); print(json.dumps(out).replace('}, "', '},\n "'))

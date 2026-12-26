"""The past as the engine reads it: at every M1 close the last price, the Expected Move engine's size (src/analyzers/expectedMove.js, at the last M5 close) and how far price went up and down in the next H minutes."""
import json, pathlib, datetime as dt, numpy as np
from zoneinfo import ZoneInfo
DATA = pathlib.Path(__file__).resolve().parent.parent / '.data'; MOVE = json.load(open(DATA / 'move.json')); NY = ZoneInfo('America/New_York')
A = np.load(DATA / 'm1.npy'); t0 = int(A[0, 0]); H, L, C = A[:, 1], A[:, 2], A[:, 3]; N = len(A)
minute = lambda y, m, d=1: int(dt.datetime(y, m, d, tzinfo=dt.timezone.utc).timestamp() // 60) - t0   # index of the candle opening then = the close at that time is the one before
h5, l5 = H.reshape(-1, 5).max(1), L.reshape(-1, 5).min(1); x = np.log(h5 / l5) ** 2 / (4 * np.log(2)); cum = np.concatenate([[0], np.cumsum(x)])
def clock(T):
    p = dt.datetime.fromtimestamp(T * 60, dt.timezone.utc).astimezone(NY); return p.hour + (24 if p.weekday() > 4 else 0)
hours = np.array([clock(t0 + 60 * k) for k in range(N // 60 + 2)])
def m5size():
    """size[k]: at the close of M5 candle k - 1 (= the open of k), a share of the price."""
    n = len(x); k = np.arange(n + 1); y = np.array(MOVE['clock'])[hours[(k * 5) // 60]].astype(float)
    for w, b in zip(MOVE['windows'], MOVE['weights']): v = np.full(n + 1, np.nan); v[w:] = (cum[w:] - cum[:-w]) / w; y += b * np.log(np.sqrt(v) + MOVE['floor'])
    y[:288] = np.nan; return np.exp(y)
SIZE5 = m5size()
# ATR(14) of M5 as the app's range engine has it (Wilder)
c5 = C.reshape(-1, 5)[:, -1]; tr = np.maximum(h5, np.concatenate([[c5[0]], c5[:-1]])) - np.minimum(l5, np.concatenate([[c5[0]], c5[:-1]]))
ATR5 = np.empty(len(tr) + 1); ATR5[:14] = np.nan; a = tr[:14].mean(); ATR5[14] = a
for i in range(14, len(tr)): a = (a * 13 + tr[i]) / 14; ATR5[i + 1] = a
def ahead(h):
    """up[i], down[i]: how far (a share of the price) the highs and lows of candles i … i + h - 1 go from the close of candle i - 1."""
    from numpy.lib.stride_tricks import sliding_window_view as W
    up, dn = np.full(N + 1, np.nan), np.full(N + 1, np.nan); up[1:N - h + 1] = np.log(W(H, h).max(1)[1:] / C[:N - h]); dn[1:N - h + 1] = np.log(C[:N - h] / W(L, h).min(1)[1:]); return up, dn
"""i: the minute the reading is made at (candle i has just opened, i - 1 has closed)."""
size_at = lambda i: SIZE5[i // 5]

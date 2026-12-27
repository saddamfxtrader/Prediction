"""
Pattern Score, what it is made of. At every M5 close the last two finished candles of M1, of M5 and of M15 are read. Everything is counted in the timeframe's own ATR (Wilder, 14: src/analyzers/range.js atrSeries).
A candle is one of 12 kinds: its side (up, or down), its body (small under SMALL, middle, big over BIG), and whether it has a long wick (over WICK) at the end it was going to. The kind of the one before and its own make
one of 144 patterns. And the sizes: the body and the two wicks of the last 3 candles.
"""
import numpy as np
SMALL, BIG, WICK, ATR, BACK = .2, .7, .35, 14, 3; TF = (('M1', 1), ('M5', 5), ('M15', 15))
def atr(h, l, c, n=ATR):
    tr = np.maximum(h - l, np.maximum(np.abs(h - np.r_[c[0], c[:-1]]), np.abs(l - np.r_[c[0], c[:-1]]))); tr[0] = h[0] - l[0]; out = np.full(len(tr), np.nan); a = float(tr[:n].mean()); out[n - 1] = a; k = n - 1; T = tr.tolist(); q = []
    for x in T[n:]: a = (a * k + x) / n; q.append(a)
    out[n:] = q; return out
def group(b, k):
    """b: o h l c of M1 candles from a whole quarter-hour on; -> those of k minutes."""
    n = len(b[0]) // k * k; o, h, l, c = (x[:n].reshape(-1, k) for x in b); return o[:, 0], h.max(1), l.min(1), c[:, -1]
def kinds(o, h, l, c, a):
    body = (c - o) / a; up = c >= o; wick = np.where(up, h - np.maximum(o, c), np.minimum(o, c) - l) / a; size = np.where(np.abs(body) < SMALL, 0, np.where(np.abs(body) < BIG, 1, 2)); return up * 6 + size * 2 + (wick > WICK)
def read(m1, start=300):
    """m1: o h l c. -> i: the M5 candles read at their close (start ...), codes (n x 3): the pattern of M1, M5, M15, 0 ... 143, sizes (n x 27)."""
    n = len(m1[0]) // 5; i = np.arange(start, n); codes, sizes = [], []
    for name, k in TF:
        o, h, l, c = group(m1, k); a = atr(h, l, c); j = (i + 1) * 5 // k - 1; q = kinds(o, h, l, c, a); codes.append(q[j - 1] * 12 + q[j]); A = a[j]
        for b in range(BACK): sizes += [np.clip((c - o)[j - b] / A, -3, 3), np.clip((h - np.maximum(o, c))[j - b] / A, 0, 3), np.clip((np.minimum(o, c) - l)[j - b] / A, 0, 3)]
    return i, np.stack(codes, 1), np.stack(sizes, 1)
def heat(c):
    """Overheat (../overheat/tools/measure.py) at each M1 close: how much hotter the up side is."""
    r = np.r_[0, np.diff(np.log(c))]; k = .5 ** (1 / 3); w = (1 - k) * k ** np.arange(60); a = np.cumsum(np.abs(r)); u = np.r_[np.full(960, np.nan), (a[960:] - a[:-960]) / 960]; return np.convolve(r, w)[:len(r)] / np.where(u > 0, u, np.nan)

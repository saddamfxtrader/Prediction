# python3 -I tools/trap15.py all : the word TRAPPED on the running M15 candle: how much of the time, how often it comes and goes; and at the close: the next M15 candle. 1 Apr - 13 Jul 2026 (seconds)
import array, glob, os, sys
from concurrent.futures import ProcessPoolExecutor
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '.data', 's'); R = 8
def word(bars, c):
    v = [b for b in bars if b[2] > 0]
    if not v: return None
    lo, hi = min(b[1] for b in v), max(b[0] for b in v)
    if hi <= lo: return None
    st = (hi - lo) / R; n = [0.0] * R; V = 0
    for h, l, vol, bv in v:
        d = 2 * bv - vol; V += vol
        if h <= l: n[min(R - 1, int((l - lo) / st))] += d; continue
        for j in range(int((l - lo) / st), R):
            if lo + j * st >= h: break
            y0, y1 = max(l, lo + j * st), min(h, lo + (j + 1) * st)
            if y1 > y0: n[j] += d * (y1 - y0) / (h - l)
    at = (c - lo) / (hi - lo); up = sum(n[5:]) / V >= .06 and at <= .4; dn = -sum(n[:3]) / V >= .06 and at >= .6
    return 1 if up and not dn else -1 if dn and not up else 0
def day(f):
    S = array.array('f'); S.frombytes(open(f, 'rb').read()); out = []
    for i in range(len(S) // 6 // 900):
        b = [tuple(S[6 * (900 * i + k):6 * (900 * i + k) + 6]) for k in range(900)]; q = [(x[1], x[2], x[4], x[5]) for x in b]
        w = [word(q[:e], b[e - 1][3]) for e in range(20, 901, 10)]; out.append((b[0][0], b[-1][3], w))
    return out
if __name__ == '__main__':
    F = [f for f in sorted(glob.glob(D + '/*.f32')) if '2026-04-01' <= os.path.basename(f)[:10] <= '2026-07-13']
    with ProcessPoolExecutor(4) as X: days = list(X.map(day, F[::3] if len(sys.argv) < 2 else F))
    C = [c for d in days for c in d]; W = [x for c in C for x in c[2]]; print(len(F), 'days', len(C), 'candles'); print('share of the time TRAPPED', sum(1 for x in W if x) / len(W)); print('changes a candle', sum(sum(1 for a, b in zip(c[2], c[2][1:]) if a != b) for c in C) / len(C)); print('before minute 2:', sum(1 for c in C for x in c[2][:10] if x) / sum(len(c[2][:10]) for c in C)); print('at the close', sum(1 for c in C if c[2][-1]) / len(C))
    h = n = 0
    for d in days:
        for a, b in zip(d, d[1:]):
            s = a[2][-1]
            if s and b[1] != b[0]: n += 1; h += (b[1] - b[0]) * s < 0
    print('next M15 candle against the stuck side', h, n, h / max(1, n))

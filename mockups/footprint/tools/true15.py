# python3 -I tools/true15.py : the RUNNING M15 candle's footprint. Six days' real trades against the same eight cells made of (sec) 1-second bars alone, (min) finished M1 candles + the running minute's
# seconds, (mix) M1 candles before the running M5 candle + its seconds; read at the 4th, 8th, 12th minute and at the close -> data/true15.json
import array, io, json, os, subprocess, zipfile
from concurrent.futures import ProcessPoolExecutor
H = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); DAYS = ['2026-02-10', '2026-03-07', '2026-03-24', '2026-04-15', '2026-05-23', '2026-06-18']; R = 8; AT = [230, 470, 710, 900]
def spread(bars, lo, st):
    o = [[0.0, 0.0] for _ in range(R)]
    for h, l, v, bv in bars:
        if v <= 0: continue
        if h <= l: r = o[max(0, min(R - 1, int((l - lo) / st)))]; r[0] += bv; r[1] += v - bv; continue
        for j in range(max(0, int((l - lo) / st)), R):
            if lo + j * st >= h: break
            y0, y1 = max(l, lo + j * st), min(h, lo + (j + 1) * st)
            if y1 > y0: w = (y1 - y0) / (h - l); o[j][0] += w * bv; o[j][1] += w * (v - bv)
    return o
def one(day):
    z = subprocess.run(['curl', '-fsS', '-m', '100', '--retry', '4', f'https://data.binance.vision/data/spot/daily/aggTrades/BTCUSDT/BTCUSDT-aggTrades-{day}.zip'], capture_output=True, check=True).stdout
    T = [[] for _ in range(96)]
    with zipfile.ZipFile(io.BytesIO(z)) as Z:
        for line in Z.read(Z.namelist()[0]).split(b'\n'):
            p = line.split(b',')
            if len(p) < 7 or not p[0].isdigit(): continue
            t = int(p[5]); t = t / 1e6 if t > 10**14 else t / 1e3; t %= 86400; T[int(t // 900)].append((float(p[1]), float(p[2]), p[6] in (b'true', b'True'), t % 900))
    S = array.array('f'); S.frombytes(open(f'{H}/.data/s/{day}.f32', 'rb').read()); out = []
    for i, tr in enumerate(T):
        sec = [(lambda x: (x[1], x[2], x[4], x[5]))(S[6 * (900 * i + k):6 * (900 * i + k) + 6]) for k in range(900)]
        def minutes(a, b):
            m = []
            for q in range(a, b, 60):
                w = [x for x in sec[q:q + 60] if x[2] > 0]
                if w: m.append((max(x[0] for x in w), min(x[1] for x in w), sum(x[2] for x in w), sum(x[3] for x in w)))
            return m
        for e in AT:
            now = [x for x in tr if x[3] < e]
            if not now: continue
            lo, hi = min(x[0] for x in now), max(x[0] for x in now)
            if hi <= lo: continue
            st = (hi - lo) / R; a = [[0.0, 0.0] for _ in range(R)]
            for p, q, maker, _ in now: a[min(R - 1, int((p - lo) / st))][1 if maker else 0] += q
            five = (e - 1) // 300 * 300; one_ = (e - 1) // 60 * 60
            for way, bars in (('sec', sec[:e]), ('min', minutes(0, one_) + sec[one_:e]), ('mix', minutes(0, five) + sec[five:e])):
                b = spread(bars, lo, st); va, vb = [sum(x) for x in a], [sum(x) for x in b]; pa, pb = va.index(max(va)), vb.index(max(vb))
                out.append((way, e, pa == pb, abs(pa - pb) <= 1, [(v, (x[0] / v - y[0] / w) * 100, (x[0] > x[1]) == (y[0] > y[1])) for x, y, v, w in zip(a, b, va, vb) if v > 0 and w > 0]))
    return out
if __name__ == '__main__':
    with ProcessPoolExecutor(4) as X: r = [x for d in X.map(one, DAYS) for x in d]
    res = {}
    for way in ('sec', 'min', 'mix'):
        for e in AT + [0]:
            q = [x for x in r if x[0] == way and (e == 0 or x[1] == e)]; cells = [c for x in q for c in x[4]]; V = sum(c[0] for c in cells); s = sorted((abs(c[1]), c[0]) for c in cells); acc = 0; med = p80 = None
            for d, v in s:
                acc += v
                if med is None and acc >= 0.5 * V: med = d
                if p80 is None and acc >= 0.8 * V: p80 = d
            res[f'{way} {e or "all"}'] = dict(n=len(q), poc=round(sum(x[2] for x in q) / len(q), 3), near=round(sum(x[3] for x in q) / len(q), 3), side=round(sum(c[0] for c in cells if c[2]) / V, 3), pct_off_median=round(med, 1), pct_off_80=round(p80, 1))
    json.dump(res, open(f'{H}/data/true15.json', 'w'), indent=1)
    for k, v in res.items(): print(k, v)

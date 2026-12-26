# python3 -I tools/true.py : condition 1. Six days' real trades (aggTrades) against the same footprint made of seconds -> data/true.json
import array, io, json, os, subprocess, zipfile
from concurrent.futures import ProcessPoolExecutor
H = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); DAYS = ['2026-02-10', '2026-03-07', '2026-03-24', '2026-04-15', '2026-05-23', '2026-06-18']; R = 8
def one(day):
    z = subprocess.run(['curl', '-fsS', '-m', '100', '--retry', '4', f'https://data.binance.vision/data/spot/daily/aggTrades/BTCUSDT/BTCUSDT-aggTrades-{day}.zip'], capture_output=True, check=True).stdout
    T = [[] for _ in range(288)]
    with zipfile.ZipFile(io.BytesIO(z)) as Z:
        for line in Z.read(Z.namelist()[0]).split(b'\n'):
            p = line.split(b',')
            if len(p) < 7 or not p[0].isdigit(): continue
            t = int(p[5]); t = t / 1e6 if t > 10**14 else t / 1e3; T[int(t % 86400 // 300)].append((float(p[1]), float(p[2]), p[6] in (b'true', b'True')))
    S = array.array('f'); S.frombytes(open(f'{H}/.data/s/{day}.f32', 'rb').read()); o = dict(day=day, candles=0, poc=0, near=0, vol=0.0, same=0.0, moved=0.0, off=0.0)
    for i, tr in enumerate(T):
        if not tr: continue
        lo, hi = min(x[0] for x in tr), max(x[0] for x in tr)
        if hi <= lo: continue
        st = (hi - lo) / R; a = [[0.0, 0.0] for _ in range(R)]; b = [[0.0, 0.0] for _ in range(R)]
        for p, q, maker in tr: a[min(R - 1, int((p - lo) / st))][1 if maker else 0] += q
        for k in range(300):
            _, h, l, _, v, bv = S[6 * (300 * i + k):6 * (300 * i + k) + 6]
            if v <= 0: continue
            if h <= l: r = b[max(0, min(R - 1, int((l - lo) / st)))]; r[0] += bv; r[1] += v - bv; continue
            for j in range(max(0, int((l - lo) / st)), R):
                y0, y1 = max(l, lo + j * st), min(h, lo + (j + 1) * st)
                if lo + j * st >= h: break
                if y1 > y0: w = (y1 - y0) / (h - l); b[j][0] += w * bv; b[j][1] += w * (v - bv)
        va, vb = [sum(x) for x in a], [sum(x) for x in b]; pa, pb = va.index(max(va)), vb.index(max(vb)); o['candles'] += 1; o['poc'] += pa == pb; o['near'] += abs(pa - pb) <= 1
        for x, y, v in zip(a, b, va): o['vol'] += v; o['same'] += v * ((x[0] > x[1]) == (y[0] > y[1])); o['moved'] += (abs(x[0] - y[0]) + abs(x[1] - y[1])) / 2
        o['off'] = max(o['off'], abs(sum(va) - sum(vb)) / sum(va))
    return o
if __name__ == '__main__':
    with ProcessPoolExecutor(4) as X: r = list(X.map(one, DAYS))
    s = {k: sum(x[k] for x in r) for k in ('candles', 'poc', 'near', 'vol', 'same', 'moved')}; out = dict(days=r, all=dict(candles=s['candles'], poc_same=s['poc'] / s['candles'], poc_same_or_next=s['near'] / s['candles'], side_same_by_volume=s['same'] / s['vol'], volume_in_another_place=s['moved'] / s['vol']))
    json.dump(out, open(f'{H}/data/true.json', 'w'), indent=1); print(json.dumps(out['all'], indent=1)); print([(x['day'], round(x['near'] / x['candles'], 3), round(x['same'] / x['vol'], 3), round(x['off'], 5)) for x in r])

# python3 -I mockups/footprint/tools/fetch.py : the 1-second candles of 20 January to 13 July 2026 (data.binance.vision) -> .data/s/<day>.f32, 86400 rows of o h l c v bv (little-endian float32)
import array, datetime as D, io, os, subprocess, sys, zipfile
from concurrent.futures import ProcessPoolExecutor
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '.data', 's')
def one(day):
    f = os.path.join(OUT, day + '.f32')
    if os.path.exists(f): return day, 0
    u = f'https://data.binance.vision/data/spot/daily/klines/BTCUSDT/1s/BTCUSDT-1s-{day}.zip'
    z = subprocess.run(['curl', '-fsS', '-m', '60', '--retry', '4', u], capture_output=True, check=True).stdout
    t0 = int(D.datetime.fromisoformat(day + 'T00:00:00+00:00').timestamp()); a = array.array('f', [0.0]) * (86400 * 6); seen = 0
    with zipfile.ZipFile(io.BytesIO(z)) as Z:
        for line in Z.read(Z.namelist()[0]).split(b'\n'):
            p = line.split(b',')
            if len(p) < 10 or not p[0].isdigit(): continue
            t = int(p[0]); t = t // 1_000_000 if t > 10**14 else t // 1000; i = 6 * (t - t0)
            a[i], a[i+1], a[i+2], a[i+3], a[i+4], a[i+5] = float(p[1]), float(p[2]), float(p[3]), float(p[4]), float(p[5]), float(p[9]); seen += 1
    with open(f + '.part', 'wb') as w: a.tofile(w)
    os.rename(f + '.part', f); return day, 86400 - seen
if __name__ == '__main__':
    d, end = D.date(2026, 1, 20), D.date(2026, 7, 13); days = []
    while d <= end: days.append(d.isoformat()); d += D.timedelta(1)
    with ProcessPoolExecutor(4) as X: r = list(X.map(one, days))
    print(len(r), 'days; seconds missing:', {k: v for k, v in r if v})

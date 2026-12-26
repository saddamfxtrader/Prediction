"""python3 -I tools/days.py FIRST LAST : each day's 1-second candles out of Binance's own archive, as 5-second bars (open, high, low, close in cents) -> .data/days/DAY.npy. A day that is there is left."""
import sys, os, io, zipfile, datetime as dt, urllib.request, time, numpy as np
from concurrent.futures import ProcessPoolExecutor
HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '.data', 'days')
def one(d):
    out = os.path.join(HERE, d + '.npy')
    if os.path.exists(out): return None
    for n in range(4):
        try:
            raw = urllib.request.urlopen(f'https://data.binance.vision/data/spot/daily/klines/BTCUSDT/1s/BTCUSDT-1s-{d}.zip', timeout=60).read(); break
        except Exception as e:
            if n == 3: return f'{d}: {e}'
            time.sleep(2 * (n + 1))
    with zipfile.ZipFile(io.BytesIO(raw)) as z: A = np.loadtxt(io.BytesIO(z.read(z.namelist()[0])), delimiter=',', usecols=(0, 1, 2, 3, 4))
    t = A[:, 0]; t = (t // (1_000_000 if t[0] > 1e14 else 1000)).astype(np.int64); day = int(dt.datetime.fromisoformat(d + 'T00:00:00+00:00').timestamp())
    if len(t) != 86400 or t[0] != day or not np.all(np.diff(t) == 1): return f'{d}: not whole ({len(t)})'
    B = np.rint(A[:, 1:] * 100).astype(np.int32).reshape(17280, 5, 4)
    np.save(out, np.stack([B[:, 0, 0], B[:, :, 1].max(1), B[:, :, 2].min(1), B[:, 4, 3]], 1)); return None
if __name__ == '__main__':
    a, b = (dt.date.fromisoformat(x) for x in sys.argv[1:3]); days = [str(a + dt.timedelta(i)) for i in range((b - a).days + 1)]
    with ProcessPoolExecutor(8) as ex: bad = [x for x in ex.map(one, days) if x]
    print(len(days), 'days;', len(bad), 'not there', *bad, sep='\n')

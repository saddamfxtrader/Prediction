"""python3 -I tools/days.py COIN FIRST LAST [WORKERS]: a day's 1-second candles out of Binance's own archive -> .data/days/COIN/DAY.npz: m1 (1440 x o h l c), at (288 x the price 5, 30 and 60 seconds after each M5 candle's open). A day that is there is left. BTC is refused: its days after 13 July 2026 are kept for the running paper tests."""
import sys, os, io, zipfile, datetime as dt, urllib.request, time, numpy as np
from concurrent.futures import ProcessPoolExecutor
HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '.data', 'days')
def one(q):
    s, d = q; out = f'{HERE}/{s}/{d}.npz'
    if os.path.exists(out): return None
    for n in range(4):
        try: raw = urllib.request.urlopen(f'https://data.binance.vision/data/spot/daily/klines/{s}USDT/1s/{s}USDT-1s-{d}.zip', timeout=60).read(); break
        except Exception as e:
            if n == 3: return f'{s} {d}: {e}'
            time.sleep(2 * (n + 1))
    with zipfile.ZipFile(io.BytesIO(raw)) as z: A = np.loadtxt(io.BytesIO(z.read(z.namelist()[0])), delimiter=',', usecols=(0, 1, 2, 3, 4))
    t = (A[:, 0] // (1_000_000 if A[0, 0] > 1e14 else 1000)).astype(np.int64); day = int(dt.datetime.fromisoformat(d + 'T00:00:00+00:00').timestamp())
    if len(t) != 86400 or t[0] != day or not np.all(np.diff(t) == 1): return f'{s} {d}: not whole ({len(t)})'
    X = A[:, 1:].reshape(1440, 60, 4); np.savez(out, m1=np.column_stack([X[:, 0, 0], X[:, :, 1].max(1), X[:, :, 2].min(1), X[:, -1, 3]]), at=A[:, 1].reshape(288, 300)[:, [5, 30, 60]]); return None
if __name__ == '__main__':
    s, a, b = sys.argv[1], *(dt.date.fromisoformat(x) for x in sys.argv[2:4]); assert s != 'BTC', 'kept for the paper tests'
    os.makedirs(os.path.join(HERE, s), exist_ok=True); days = [(s, str(a + dt.timedelta(i))) for i in range((b - a).days + 1)]
    with ProcessPoolExecutor(int(sys.argv[4]) if len(sys.argv) > 4 else 4) as ex: bad = [x for x in ex.map(one, days) if x]
    print(s, len(days), 'days;', len(bad), 'not there', *bad)

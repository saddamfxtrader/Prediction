"""python3 -I tools/days.py COIN FIRST LAST [WORKERS]: a day out of Binance's own archive -> .data/days/COIN/DAY.npz: m1 (1440 x o h l c, Binance's own M1 candles: one put together from seconds opens at the last price when its first second had no trade), at (288 x the price 5, 30 and 60 seconds after each M5 candle's open, from the 1-second candles). A day that is there is left. BTC is refused: its days after 13 July 2026 are kept for the running paper tests."""
import sys, os, io, zipfile, datetime as dt, urllib.request, time, numpy as np
from concurrent.futures import ProcessPoolExecutor
HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '.data', 'days')
def rows(s, d, k, cols):
    for n in range(4):
        try: raw = urllib.request.urlopen(f'https://data.binance.vision/data/spot/daily/klines/{s}USDT/{k}/{s}USDT-{k}-{d}.zip', timeout=60).read(); break
        except Exception:
            if n == 3: raise
            time.sleep(2 * (n + 1))
    with zipfile.ZipFile(io.BytesIO(raw)) as z: A = np.loadtxt(io.BytesIO(z.read(z.namelist()[0])), delimiter=',', usecols=cols)
    t = (A[:, 0] // (1_000_000 if A[0, 0] > 1e14 else 1000)).astype(np.int64); day = int(dt.datetime.fromisoformat(d + 'T00:00:00+00:00').timestamp()); w = {'1s': 1, '1m': 60}[k]
    if len(t) != 86400 // w or t[0] != day or not np.all(np.diff(t) == w): raise ValueError(f'{k} not whole ({len(t)})')
    return A[:, 1:]
def one(q):
    s, d = q; out = f'{HERE}/{s}/{d}.npz'
    if os.path.exists(out): return None
    try: m1, at = rows(s, d, '1m', (0, 1, 2, 3, 4)), rows(s, d, '1s', (0, 1))[:, 0].reshape(288, 300)[:, [5, 30, 60]]
    except Exception as e: return f'{s} {d}: {e}'
    np.savez(out, m1=m1, at=at); return None
if __name__ == '__main__':
    s, a, b = sys.argv[1], *(dt.date.fromisoformat(x) for x in sys.argv[2:4]); assert s != 'BTC', 'kept for the paper tests'
    os.makedirs(os.path.join(HERE, s), exist_ok=True); days = [(s, str(a + dt.timedelta(i))) for i in range((b - a).days + 1)]
    with ProcessPoolExecutor(int(sys.argv[4]) if len(sys.argv) > 4 else 4) as ex: bad = [x for x in ex.map(one, days) if x]
    print(s, len(days), 'days;', len(bad), 'not there', *bad)

"""python3 -I tools/days.py COIN FIRST LAST : each day's 1-second candles out of Binance's own archive, as 5-second opens and closes -> .data/COIN/DAY.npy (17280 x 2). A day that is there is left. BTC after 13 July 2026 is refused: those days are kept for the running paper tests."""
import sys, os, io, zipfile, datetime as dt, urllib.request, time, numpy as np
from concurrent.futures import ProcessPoolExecutor
HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '.data')
def one(q):
    s, d = q; out = os.path.join(HERE, s, d + '.npy')
    if os.path.exists(out): return None
    for n in range(4):
        try: raw = urllib.request.urlopen(f'https://data.binance.vision/data/spot/daily/klines/{s}/1s/{s}-1s-{d}.zip', timeout=60).read(); break
        except Exception as e:
            if n == 3: return f'{s} {d}: {e}'
            time.sleep(2 * (n + 1))
    with zipfile.ZipFile(io.BytesIO(raw)) as z: A = np.loadtxt(io.BytesIO(z.read(z.namelist()[0])), delimiter=',', usecols=(0, 1, 4))
    t = (A[:, 0] // (1_000_000 if A[0, 0] > 1e14 else 1000)).astype(np.int64); day = int(dt.datetime.fromisoformat(d + 'T00:00:00+00:00').timestamp())
    if len(t) != 86400 or t[0] != day or not np.all(np.diff(t) == 1): return f'{s} {d}: not whole ({len(t)})'
    np.save(out, np.column_stack([A[::5, 1], A[4::5, 2]])); return None
if __name__ == '__main__':
    s, a, b = sys.argv[1], *(dt.date.fromisoformat(x) for x in sys.argv[2:4]); assert s in ('ETHUSDT', 'SOLUSDT', 'XRPUSDT') or b <= dt.date(2026, 7, 13), 'kept for the paper tests'
    os.makedirs(os.path.join(HERE, s), exist_ok=True); days = [(s, str(a + dt.timedelta(i))) for i in range((b - a).days + 1)]
    with ProcessPoolExecutor(int(sys.argv[4]) if len(sys.argv) > 4 else 6) as ex: bad = [x for x in ex.map(one, days) if x]
    print(s, len(days), 'days;', len(bad), 'not there', *bad)

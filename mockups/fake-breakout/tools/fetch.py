"""python3 -I mockups/fake-breakout/tools/fetch.py : BTCUSDT M1 of 2023-12-01 to 2026-07-13, spot and USD-M futures (data.binance.vision, public, no key) -> .data/spot.npy, .data/fut.npy: o h l c v bv n per minute (a missing minute: the last close, no volume); open interest every 5 minutes -> .data/oi.npy"""
import io, subprocess, zipfile, pathlib, sys, datetime as dt, numpy as np
from concurrent.futures import ThreadPoolExecutor
OUT = pathlib.Path(__file__).resolve().parent.parent / '.data'; OUT.mkdir(exist_ok=True); A, B = dt.date(2023, 12, 1), dt.date(2026, 7, 14); T0 = int(dt.datetime(2023, 12, 1, tzinfo=dt.timezone.utc).timestamp()) // 60; N = (B - A).days * 1440
U = 'https://data.binance.vision/data/%s/klines/BTCUSDT/1m/BTCUSDT-1m-%s.zip'
months = ['%d-%02d' % (2023 + (11 + m) // 12, (11 + m) % 12 + 1) for m in range(31)]; days = ['2026-07-%02d' % d for d in range(1, 14)]
def rows(u):
    r = subprocess.run(['curl', '-fsS', '--retry', '4', '-m', '90', u], capture_output=True)
    if r.returncode: return None
    z = zipfile.ZipFile(io.BytesIO(r.stdout)); return [k.split(',') for k in z.read(z.namelist()[0]).decode().split('\n')]
def one(u):
    out = []
    for k in rows(u) or sys.exit(f'nothing at {u}'):
        if len(k) > 9 and k[0].isdigit(): t = int(k[0]); out.append((t // (60_000_000 if t > 1e14 else 60_000), *(float(k[j]) for j in (1, 2, 3, 4, 5, 9, 8))))
    return np.array(out)
def market(name, kind):
    with ThreadPoolExecutor(8) as ex: a = np.concatenate(list(ex.map(one, [U % (f'{kind}/monthly', m) for m in months] + [U % (f'{kind}/daily', d) for d in days])))
    X = np.full((N, 7), np.nan); i = a[:, 0].astype(int) - T0; ok = (i >= 0) & (i < N); X[i[ok]] = a[ok, 1:]; gone = np.flatnonzero(np.isnan(X[:, 0]))
    for g in gone: X[g] = [X[g - 1, 3]] * 4 + [0, 0, 0]
    np.save(OUT / f'{name}.npy', X); print(name, N, 'minutes, missing', len(gone))
def interest(d):
    r = rows(f'https://data.binance.vision/data/futures/um/daily/metrics/BTCUSDT/BTCUSDT-metrics-{d}.zip'); out = []
    for k in r or []:
        if len(k) > 3 and k[0][:2] == '20': out.append((int(dt.datetime.fromisoformat(k[0] + '+00:00').timestamp()) // 300, float(k[2])))
    return out
if 'oi' not in sys.argv[1:]: market('spot', 'spot'); market('fut', 'futures/um')
else:
    with ThreadPoolExecutor(12) as ex: r = [x for p in ex.map(interest, [(A + dt.timedelta(k)).isoformat() for k in range((B - A).days)]) for x in p]
    O = np.full(N // 5 + 1, np.nan); a = np.array(r); i = a[:, 0].astype(int) - T0 // 5; ok = (i >= 0) & (i < len(O)); O[i[ok]] = a[ok, 1]; np.save(OUT / 'oi.npy', O); print('open interest', len(O), 'missing', int(np.isnan(O).sum()))

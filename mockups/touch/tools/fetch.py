"""python3 -I mockups/touch/tools/fetch.py : BTCUSDT M1 of 2024-12-30 to 2026-07-13 (data.binance.vision, public, no key) -> .data/m1.npy: t (minutes), h, l, c; and the Expected Move engine's own numbers -> .data/move.json"""
import io, subprocess, zipfile, pathlib, datetime as dt, numpy as np
from concurrent.futures import ThreadPoolExecutor
OUT = pathlib.Path(__file__).resolve().parent.parent / '.data'; OUT.mkdir(exist_ok=True); U = 'https://data.binance.vision/data/spot/%s/klines/BTCUSDT/1m/BTCUSDT-1m-%s.zip'
names = [('daily', '2024-12-%02d' % d) for d in (30, 31)] + [('monthly', '%d-%02d' % (2025 + m // 12, m % 12 + 1)) for m in range(18)] + [('daily', '2026-07-%02d' % d) for d in range(1, 14)]
def one(n):
    z = zipfile.ZipFile(io.BytesIO(subprocess.run(['curl', '-fsS', '--retry', '3', '-m', '60', U % n], check=True, capture_output=True).stdout)); rows = z.read(z.namelist()[0]).decode().split('\n'); out = []
    for r in rows:
        k = r.split(',')
        if len(k) > 5 and k[0].isdigit(): t = int(k[0]); out.append((t // (60_000_000 if t > 1e14 else 60_000), float(k[2]), float(k[3]), float(k[4])))
    return np.array(out)
with ThreadPoolExecutor(8) as ex: A = np.concatenate(list(ex.map(one, names)))
d = np.diff(A[:, 0]); print(len(A), 'candles', *[dt.datetime.fromtimestamp(x * 60, dt.timezone.utc).isoformat() for x in (A[0, 0], A[-1, 0])], 'holes', int((d != 1).sum()), 'missing', int(d.sum() - len(d))); np.save(OUT / 'm1.npy', A)
js = "import('%s').then((m) => process.stdout.write(JSON.stringify(m.MOVE)))" % (OUT.parents[2] / 'src/analyzers/expectedMove.js').as_posix(); (OUT / 'move.json').write_text(subprocess.run(['node', '-e', js], check=True, capture_output=True, text=True).stdout)

"""python3 -I tools/klines.py FOLDER : Binance's own monthly archives of BTCUSDT M1 candles (BTCUSDT-1m-YYYY-MM.zip) in FOLDER -> .data/k/YYYY-MM.json, for tools/overlap.mjs. No month after June 2026."""
import sys, os, io, json, zipfile, numpy as np
HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '.data', 'k'); os.makedirs(HERE, exist_ok=True)
for m in ('2025-12', *(f'2026-0{i}' for i in range(1, 7))):
    z = zipfile.ZipFile(os.path.join(sys.argv[1], f'BTCUSDT-1m-{m}.zip')); A = np.loadtxt(io.BytesIO(z.read(z.namelist()[0])), delimiter=',', usecols=(0, 1, 2, 3, 4, 5, 9, 8))
    if A[0, 0] > 1e14: A[:, 0] //= 1000
    json.dump([[int(r[0]), *map(float, r[1:7]), int(r[7])] for r in A], open(os.path.join(HERE, m + '.json'), 'w'))

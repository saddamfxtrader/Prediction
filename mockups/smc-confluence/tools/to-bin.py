"""python3 -I tools/to-bin.py : Binance's monthly archives in .data/raw as two Float64 files of rows t(ms) o h l c v bv, in time order: btc-m1.f64 and eth-m5.f64. Gaps and bad rows are told, never filled."""
import os, zipfile, array
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '.data')
for name, out, step in (('BTCUSDT-1m', 'btc-m1.f64', 60000), ('ETHUSDT-5m', 'eth-m5.f64', 300000)):
    rows, bad = [], 0
    for f in sorted(x for x in os.listdir(f'{D}/raw') if x.startswith(name) and x.endswith('.zip')):
        z = zipfile.ZipFile(f'{D}/raw/{f}')
        for line in z.read(z.namelist()[0]).decode().splitlines():
            p = line.split(',')
            if not p[0].isdigit(): continue
            t = int(p[0]); t = t // 1000 if t > 10**14 else t
            r = (float(t), *(float(p[k]) for k in (1, 2, 3, 4, 5, 9)))
            if not (r[2] >= max(r[1], r[4]) and 0 < r[3] <= min(r[1], r[4])): bad += 1; continue
            rows.append(r)
    rows.sort(key=lambda r: r[0]); gaps = sum(1 for a, b in zip(rows, rows[1:]) if b[0] - a[0] != step)
    a = array.array('d')
    for r in rows: a.extend(r)
    open(f'{D}/{out}', 'wb').write(a.tobytes()); print(out, len(rows), 'candles; bad', bad, '; gaps', gaps)

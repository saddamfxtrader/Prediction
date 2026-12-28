"""python3 -I tools/to-bin.py : the archives of .data/raw as one Float64 file of rows t(ms) o h l c v bv, in time order, up to 13 July 2026: btc-m1.f64. Gaps and bad rows are told, never filled."""
import os, zipfile, array, calendar
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '.data'); END = calendar.timegm((2026, 7, 14, 0, 0, 0)) * 1000; rows, bad = [], 0
for f in sorted(x for x in os.listdir(f'{D}/raw') if x.endswith('.zip')):
    z = zipfile.ZipFile(f'{D}/raw/{f}')
    for line in z.read(z.namelist()[0]).decode().splitlines():
        p = line.split(',')
        if not p[0].isdigit(): continue
        t = int(p[0]); t = t // 1000 if t > 10**14 else t
        if t >= END: continue
        r = (float(t), *(float(p[k]) for k in (1, 2, 3, 4, 5, 9)))
        if not (r[2] >= max(r[1], r[4]) and 0 < r[3] <= min(r[1], r[4])): bad += 1; continue
        rows.append(r)
rows.sort(key=lambda r: r[0]); gaps = sum(1 for a, b in zip(rows, rows[1:]) if b[0] - a[0] != 60000); a = array.array('d')
for r in rows: a.extend(r)
open(f'{D}/btc-m1.f64', 'wb').write(a.tobytes()); print('btc-m1.f64', len(rows), 'candles; bad', bad, '; gaps', gaps)

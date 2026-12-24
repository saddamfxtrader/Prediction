"""The archive's M1 candles as one Float64 file: rows of t(ms) o h l c v bv, in time order. Reports gaps and bad rows, never fills them."""
import sys, os, zipfile, array
src, out = sys.argv[1], sys.argv[2]
rows, bad = [], 0
for f in sorted(x for x in os.listdir(src) if x.endswith('.zip')):
    z = zipfile.ZipFile(os.path.join(src, f))
    for line in z.read(z.namelist()[0]).decode().splitlines():
        p = line.split(',')
        if not p[0].isdigit(): continue
        t = int(p[0]); t = t // 1000 if t > 10**14 else t   # 2025 on: microseconds
        r = (float(t), float(p[1]), float(p[2]), float(p[3]), float(p[4]), float(p[5]), float(p[9]))
        if not (r[2] >= max(r[1], r[4]) and r[3] <= min(r[1], r[4]) and r[3] > 0): bad += 1; continue
        rows.append(r)
rows.sort(key=lambda r: r[0])
gaps = [(int(a[0]), int((b[0] - a[0]) / 60000) - 1) for a, b in zip(rows, rows[1:]) if b[0] - a[0] != 60000]
a = array.array('d')
for r in rows: a.extend(r)
open(out, 'wb').write(a.tobytes())
print(len(rows), 'candles; bad rows', bad, '; gaps (time, missing minutes):', gaps[:20], 'of', len(gaps), '; zero volume', sum(r[5] == 0 for r in rows))

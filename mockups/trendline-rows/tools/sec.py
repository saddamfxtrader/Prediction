"""One day of 1-second candles, Binance's zip → 86,400 × 8 doubles: t (ms) o h l c n v bv.   python3 -I tools/sec.py <zip> <out.f64>"""
import array
import csv
import io
import sys
import zipfile

src, out = sys.argv[1], sys.argv[2]
z = zipfile.ZipFile(src)
names = z.namelist()
assert len(names) == 1
a = array.array('d')
prev, gaps = None, 0
for r in csv.reader(io.TextIOWrapper(z.open(names[0]))):
    t = int(r[0])
    t = t // 1000 if t > 10 ** 14 else t  # (microseconds since 2025)
    if prev is not None and t - prev != 1000:
        gaps += 1
    prev = t
    a.extend([t, float(r[1]), float(r[2]), float(r[3]), float(r[4]), float(r[8]), float(r[5]), float(r[9])])
with open(out, 'wb') as f:
    f.write(a.tobytes())
print(src, len(a) // 8, 'seconds, gaps', gaps)

# Builds from the daily 1s zips: M5 bars (o,h,l,c,v,bv,n) and, for each M5 candle, the partial
# values at decision moments (seconds covered: OFFS), as the replay sees them (seconds t < tau).
import sys, zipfile, io, glob, os
import numpy as np, pandas as pd
ZIPS = sys.argv[1]; OUT = sys.argv[2]
OFFS = np.arange(60, 300, 15)  # 60, 75, ..., 285
files = sorted(glob.glob(os.path.join(ZIPS, 'BTCUSDT-1s-*.zip')))
fives, parts = [], []
for f in files:
    with zipfile.ZipFile(f) as z:
        name = z.namelist()[0]
        d = pd.read_csv(z.open(name), header=None, usecols=[0,1,2,3,4,5,8,9])
    d.columns = ['t','o','h','l','c','v','n','bv']
    d = d[pd.to_numeric(d.t, errors='coerce').notna()].astype({'t':'int64'})
    if d.t.iloc[0] > 1e14: d['t'] = d.t // 1000
    d['m5'] = d.t // 300000 * 300000
    d['sec'] = (d.t - d.m5) // 1000
    g = d.groupby('m5')
    b = pd.DataFrame({'o': g.o.first(), 'h': g.h.max(), 'l': g.l.min(), 'c': g.c.last(), 'v': g.v.sum(), 'bv': g.bv.sum(), 'n': g.n.sum(), 'secs': g.size()})
    fives.append(b)
    # partial values at each decision moment: seconds sec < off
    d = d.sort_values('t')
    d['cv'] = g.v.cumsum(); d['cbv'] = g.bv.cumsum()
    d['ch'] = g.h.cummax(); d['cl'] = g.l.cummin()
    for off in OFFS:
        x = d[d.sec < off].groupby('m5').last()  # the last second before the moment
        parts.append(pd.DataFrame({'m5': x.index, 'off': off, 'p': x.c.values, 'pv': x.cv.values, 'pbv': x.cbv.values, 'ph': x.ch.values, 'pl': x.cl.values}))
    print(os.path.basename(f), flush=True)
F = pd.concat(fives); F = F[~F.index.duplicated(keep='first')].sort_index()
P = pd.concat(parts, ignore_index=True)
F.to_pickle(os.path.join(OUT, 'fives.pkl')); P.to_pickle(os.path.join(OUT, 'parts.pkl'))
print('fives', len(F), 'parts', len(P))

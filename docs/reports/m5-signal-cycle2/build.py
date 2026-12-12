# Builds, from the daily 1s zips, the M5 candles, the running candle at each look (seconds < off)
# and the 1-minute closes. Output: fives.pkl, parts.pkl, minutes.pkl, m5.json in OUT.
import sys, os, glob, zipfile
import numpy as np, pandas as pd
ZIPS, OUT = sys.argv[1], sys.argv[2]
OFFS = np.arange(60, 300, 15)
extra = sys.argv[3] if len(sys.argv) > 3 else None   # optional CSV of extra 1s rows (t,o,h,l,c,v,bv)
files = sorted(glob.glob(os.path.join(ZIPS, 'BTCUSDT-1s-*.zip')))
fives, parts, mins = [], [], []
def day_frames(d):
    d = d.sort_values('t').drop_duplicates('t')
    t = d.t.values; m5 = t // 300000 * 300000; sec = (t - m5) // 1000
    g = pd.Series(m5)
    b = d.assign(m5=m5).groupby('m5').agg(o=('o', 'first'), h=('h', 'max'), l=('l', 'min'), c=('c', 'last'), v=('v', 'sum'), bv=('bv', 'sum'), secs=('t', 'size'))
    fives.append(b)
    ch = d.h.groupby(m5).cummax().values; cl = d.l.groupby(m5).cummin().values
    cv = d.v.groupby(m5).cumsum().values; cbv = d.bv.groupby(m5).cumsum().values
    c = d.c.values
    um = np.unique(m5)
    for off in OFFS:
        q = um + off * 1000
        i = np.searchsorted(t, q) - 1          # last second with t < m5 + off
        ok = (i >= 0)
        i2 = np.where(ok, i, 0)
        ok &= m5[i2] == um
        parts.append(pd.DataFrame({'m5': um[ok], 'off': off, 'p': c[i2[ok]], 'ph': ch[i2[ok]], 'pl': cl[i2[ok]], 'pv': cv[i2[ok]], 'pbv': cbv[i2[ok]]}))
    mm = t // 60000 * 60000
    mins.append(pd.Series(c, index=mm).groupby(level=0).last())
for f in files:
    with zipfile.ZipFile(f) as z:
        d = pd.read_csv(z.open(z.namelist()[0]), header=None, usecols=[0, 1, 2, 3, 4, 5, 9])
    d.columns = ['t', 'o', 'h', 'l', 'c', 'v', 'bv']
    d = d[pd.to_numeric(d.t, errors='coerce').notna()].astype({'t': 'int64'})
    if d.t.iloc[0] > 1e14: d['t'] = d.t // 1000
    day_frames(d)
if extra:
    d = pd.read_csv(extra); day_frames(d)
F = pd.concat(fives); F = F[~F.index.duplicated(keep='last')].sort_index()
P = pd.concat(parts, ignore_index=True).drop_duplicates(['m5', 'off'], keep='last')
M = pd.concat(mins); M = M[~M.index.duplicated(keep='last')].sort_index()
F.to_pickle(os.path.join(OUT, 'fives.pkl')); P.to_pickle(os.path.join(OUT, 'parts.pkl')); M.to_pickle(os.path.join(OUT, 'minutes.pkl'))
# M5 candles [t, h, l, c] for smc.mjs (the app's own SMC structure)
import json
json.dump([[int(t), float(r.h), float(r.l), float(r.c)] for t, r in F.iterrows()], open(os.path.join(OUT, 'm5.json'), 'w'))
print('fives', len(F), 'parts', len(P), 'minutes', len(M))

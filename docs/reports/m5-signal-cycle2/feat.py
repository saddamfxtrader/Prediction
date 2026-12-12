# The rule's 14 price inputs (src/engine/m5Signal.js featuresOf) at each look, from build.py's
# tables, and the NEXT candle's colour. Writes feat.pkl.
import sys, os, json
import numpy as np, pandas as pd
W = sys.argv[1]
F = pd.read_pickle(os.path.join(W, 'fives.pkl')); P = pd.read_pickle(os.path.join(W, 'parts.pkl')); M = pd.read_pickle(os.path.join(W, 'minutes.pkl'))
# sigma: RMS of the 60 one-minute log returns of the 61 minutes before the open (sigmaOf, SIGNAL.sigmaMinutes)
r = np.log(M / M.shift(1)); r2 = (r ** 2).rolling(60, min_periods=60).mean()
sig_by_minute = np.sqrt(r2)          # indexed by minute t: the window ends with the return INTO minute t
F = F.copy()
F['sigma'] = sig_by_minute.reindex(F.index - 60000).values   # the last minute before the open: t = open - 60 s
F['s5'] = F.sigma * np.sqrt(5)
idx = F.index.values
contig = np.r_[False, np.diff(idx) == 300000]
F['y_self'] = (F.c > F.o).astype(int)
nxt = F.reindex(F.index + 300000)
F['yn'] = (nxt.c.values > nxt.o.values).astype(float); F.loc[nxt.c.isna().values, 'yn'] = np.nan
F['tien'] = (nxt.c.values == nxt.o.values)
F['nusd'] = nxt.c.values - nxt.o.values
lr = lambda a, b: np.log(a / b)
cl = lambda x, c: np.clip(x, -c, c)
# previous candles (k back), as rows aligned to the decision candle
def back(k, col): return F[col].reindex(F.index - k * 300000).values
s5 = F.s5.values
X = pd.DataFrame(index=F.index)
for k in (1, 2, 3): X[f'r{k}'] = cl(lr(back(k, 'c'), back(k, 'o')) / s5, 6)
o12 = back(12, 'o'); c1 = back(1, 'c')
X['r12'] = cl(lr(c1, o12) / (s5 * np.sqrt(12)), 6)
vols = np.column_stack([back(k, 'v') for k in range(1, 13)]); X['v12'] = vols.mean(1)
X['hi12'] = np.column_stack([back(k, 'h') for k in range(1, 13)]).max(1)
X['lo12'] = np.column_stack([back(k, 'l') for k in range(1, 13)]).min(1)
v1, bv1, h1, l1, o1 = back(1, 'v'), back(1, 'bv'), back(1, 'h'), back(1, 'l'), back(1, 'o')
X['imb1'] = np.where(v1 > 0, cl((2 * bv1 - v1) / np.where(v1 > 0, v1, 1), 1), 0)
X['range1'] = cl((h1 - l1) / (o1 * s5), 8)
X['m15o'] = F.o.reindex(F.index // 900000 * 900000).values
X['h1o'] = F.o.reindex(F.index // 3600000 * 3600000).values
for c in ['o', 'sigma', 's5', 'yn', 'tien', 'nusd', 'y_self', 'c']: X[c] = F[c].values
A = P.merge(X, left_on='m5', right_index=True, how='inner')
A = A[A.sigma.notna() & (A.sigma > 0)]
s5 = A.s5.values; p = A.p.values; o = A.o.values
out = pd.DataFrame({'m5': A.m5.values, 'off': A.off.values})
out['pr'] = cl(lr(p, o) / s5, 6)
out['uw'] = cl((A.ph.values - np.maximum(o, p)) / (o * s5), 6)
out['lw'] = cl((np.minimum(o, p) - A.pl.values) / (o * s5), 6)
pv = A.pv.values
out['imb'] = np.where(pv > 0, cl((2 * A.pbv.values - pv) / np.where(pv > 0, pv, 1), 1), 0)
out['vr'] = np.where(A.v12.values > 0, cl(np.log(np.maximum(1e-9, pv / (A.off.values / 300)) / A.v12.values), 3), 0)
for c in ['r1', 'r2', 'r3', 'r12', 'imb1', 'range1']: out[c] = A[c].values
hi = np.maximum(A.hi12.values, A.ph.values); lo = np.minimum(A.lo12.values, A.pl.values)
out['pos12'] = np.where(hi > lo, (p - lo) / np.where(hi > lo, hi - lo, 1) - 0.5, 0)
out['m15pos'] = cl(lr(p, A.m15o.values) / s5, 6)
out['h1pos'] = cl(lr(p, A.h1o.values) / s5, 6)
FEAT = ['pr', 'uw', 'lw', 'imb', 'vr', 'r1', 'r2', 'r3', 'r12', 'imb1', 'range1', 'pos12', 'm15pos', 'h1pos']
out[FEAT] = out[FEAT].fillna(0)
out['y'] = A.yn.values; out['tie'] = A.tien.values; out['nusd'] = A.nusd.values
out['price'] = p; out['open'] = o; out['sigma'] = A.sigma.values; out['self_up'] = A.y_self.values
out['target'] = out.m5 + 300000
out['day'] = out.m5 // 86400000
out = out[out.y.notna()].reset_index(drop=True)
out.to_pickle(os.path.join(W, 'feat.pkl'))
print(out.shape, out.day.nunique(), 'days')

# Candle-history features at each decision moment (from the 1s zips: what the app's context
# and running candle hold), joined to the NEXT candle's colour. Writes cand.pkl.
import numpy as np, pandas as pd
F = pd.read_pickle('fives.pkl').copy(); P = pd.read_pickle('parts.pkl')
F['y'] = (F.c > F.o).astype(int)
F['yn'] = F.y.reindex(F.index + 300000).values
F['r5'] = np.log(F.c/F.o)
F['imb'] = (2*F.bv - F.v)/F.v
# sigma per 5m from the 5m returns of the last 12 candles (stand-in; the replay CSV has the app's sig1m)
F['sig'] = np.sqrt((F.r5**2).rolling(12).mean().shift(1))
for k in [1,2,3]: F[f'r{k}'] = (F.r5.shift(k-1) / F.sig)    # r1 = previous candle (shifted below)
F['r12'] = np.log(F.c/F.o.shift(11)) / (F.sig*np.sqrt(12))
F['hi12'] = F.h.rolling(12).max(); F['lo12'] = F.l.rolling(12).min()
F['v12'] = F.v.rolling(12).mean(); F['imb1'] = F.imb
F['m15o'] = F.o.groupby(F.index//900000*900000).transform('first')
F['h1o'] = F.o.groupby(F.index//3600000*3600000).transform('first')
F['range1'] = (F.h - F.l)/(F.o*F.sig)
prev = F.shift(1)  # the context as known at the open of candle k (finished candles only)
X = P.merge(pd.DataFrame({'o': F.o, 'yn': F.yn, 'sig': prev.sig, 'r1': prev.r1, 'r2': prev.r2, 'r3': prev.r3, 'r12': prev.r12,
    'hi12': prev.hi12, 'lo12': prev.lo12, 'v12': prev.v12, 'imb1': prev.imb1, 'm15o': F.m15o, 'h1o': F.h1o, 'range1': prev.range1}),
    left_on='m5', right_index=True)
X = X.dropna(subset=['yn','sig','r3','hi12','v12'])
X = X[X.sig > 0]
s = X.sig
X['pr'] = np.log(X.p/X.o)/s
X['uw'] = (X.ph - np.maximum(X.o, X.p))/(X.o*s); X['lw'] = (np.minimum(X.o, X.p) - X.pl)/(X.o*s)
X['wk'] = X.lw - X.uw
X['imb'] = (2*X.pbv - X.pv)/X.pv.replace(0, np.nan)
X['vr'] = np.log((X.pv/(X.off/300)).clip(lower=1e-9)/X.v12)
hi = np.maximum(X.hi12, X.ph); lo = np.minimum(X.lo12, X.pl)
X['pos12'] = (X.p - lo)/(hi - lo).replace(0, np.nan) - 0.5
X['m15pos'] = np.log(X.p/X.m15o)/s; X['h1pos'] = np.log(X.p/X.h1o)/s
X['slot15'] = ((X.m5 + 300000) % 900000)//300000   # the target's place in its M15 candle
X['day'] = X.m5 // 86400000
X['hour'] = (X.m5 // 3600000) % 24
X = X.fillna({'imb': 0})
X.to_pickle('cand.pkl'); print(len(X), X.off.unique())

# Features for the NEXT-candle rule at each decision moment, exactly as the app can compute
# them live. Writes feat2.pkl (features), base2.pkl (keys, label, split).
import numpy as np, pandas as pd
from lib2 import CUT
A = pd.read_pickle('all2.pkl')
A = A[A.sig1m.notna() & (A.sig1m > 0) & A.yn.notna()].copy()
s5 = A.sig1m*np.sqrt(5)              # σ of one 5-minute candle (the app: sigmaMinute × √5)
f = pd.DataFrame(index=A.index)
cl = lambda x, c: np.clip(x, -c, c)
# the running candle
f['pr'] = cl(np.log(A.price/A.open)/s5, 6)
f['uw'] = cl((A.ph - np.maximum(A.o, A.p))/(A.o*s5), 6); f['lw'] = cl((np.minimum(A.o, A.p) - A.pl)/(A.o*s5), 6)
f['imb'] = cl(A.imb, 1); f['vr'] = cl(A.vr, 3)
# finished candles before it (the context's M5 candles)
f['r1'] = cl(A.r1*A.sig/s5, 6); f['r2'] = cl(A.r2*A.sig/s5, 6); f['r3'] = cl(A.r3*A.sig/s5, 6)
f['r12'] = cl(A.r12*A.sig/s5, 6); f['imb1'] = cl(A.imb1, 1); f['range1'] = cl(A.range1*A.sig/s5, 8)
f['pos12'] = A.pos12.fillna(0)
f['m15pos'] = cl(np.log(A.price/A.m15o)/s5, 6); f['h1pos'] = cl(np.log(A.price/A.h1o)/s5, 6)
# the project's meters (M5, M15, M1), sections, structure, levels
f['m5_net'] = A.m5_net/100; f['m5_fast'] = A.m5_fast/100; f['m5_vel'] = cl(A.m5_vel/100, 1); f['m5_up'] = A.m5_up - 0.5
for c in ['vwap','structure','flow','volume','price','levels','pressure','wick','momentum']: f['s_'+c] = A['sec_'+c]/50
f['m15_net'] = A.m15_net/100; f['m15_fast'] = A.m15_fast/100; f['m15_up'] = A.m15_up - 0.5
f['m1_net'] = A.m1_net/100; f['m1_fast'] = A.m1_fast/100; f['m1_up'] = A.m1_up - 0.5
for c in ['iTrend','eTrend','iBos','iChoch','eBos','eChoch']: f[c] = A[c]
f['lvl'] = cl((A.lvlDn.fillna(5*A.atr5) - A.lvlUp.fillna(5*A.atr5))/A.atr5, 5)
f['prev'] = cl((A.prevLow - A.prevHigh)/A.atr5, 10)
f = f.fillna(0).astype(np.float32)
B = pd.DataFrame({'m5': A.m5.values, 'off': A.off.values, 'y': (A.yn == 1).astype(int).values, 'day': (A.m5 // 86400000).values,
                  'hour': A.hour.values, 'sig': A.sig1m.values, 'price': A.price.values}, index=A.index)
B['train'] = B.day < CUT
f.to_pickle('feat2.pkl'); B.to_pickle('base2.pkl')
print(f.shape, B.train.mean().round(3), B.groupby('train').m5.nunique().to_dict())
print(f.describe().T[['mean','std','min','max']].round(3).to_string())

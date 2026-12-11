# Candidates for the next-candle rule, compared on the TRAINING days only (day-blocked 5-fold
# out-of-fold). Each candidate's threshold is set to 4.0 signals an hour (first look of each
# decision candle whose P(side) reaches it, inside its window). Validation days are not read.
import numpy as np, pandas as pd, itertools, json
from lib2 import *
F = pd.read_pickle('feat2.pkl'); B = pd.read_pickle('base2.pkl')
tr = B.train.values; F = F[tr]; B = B[tr].reset_index(drop=True); F = F.reset_index(drop=True)
HOURS = B.day.nunique()*24
BARS = ['pr','uw','lw','imb','vr','r1','r2','r3','r12','imb1','range1','pos12','m15pos','h1pos']
METER = ['pr','m5_net','m5_fast','m5_vel','m5_up','s_vwap','s_structure','s_flow','s_volume','s_price','s_levels','s_pressure','s_wick','s_momentum',
         'm15_net','m15_fast','m15_up','m1_net','m1_fast','m1_up','iTrend','eTrend','iBos','iChoch','eBos','eChoch','lvl','prev']
ALL = BARS + [c for c in METER if c not in BARS]
SETS = {'reversal': None, 'bars': BARS, 'meter': METER, 'all': ALL}
OFFS = sorted(B.off.unique())
def oof_by_off(cols, l2):
    p = np.full(len(B), np.nan)
    for off in OFFS:
        m = (B.off == off).values
        p[m] = oof(F.loc[m, cols].values.astype(float), B.y.values[m], B.day.values[m], l2=l2)
    return p
def fire(p, frm, to, rate=4.0):
    """first look in [frm, to] where |p-.5| ≥ th; th tuned to `rate` an hour."""
    m = ((B.off >= frm) & (B.off <= to)).values
    idx = np.flatnonzero(m); s = np.abs(p[idx] - 0.5); cand = B.m5.values[idx]
    def first(th):
        k = idx[s >= th]; _, f = np.unique(B.m5.values[k], return_index=True); return k[f]
    lo, hi = 0.0, 0.5
    for _ in range(40):
        th = (lo+hi)/2
        if len(first(th))/HOURS > rate: lo = th
        else: hi = th
    return first(hi), 0.5 + hi
res = []
for name, cols in SETS.items():
    for l2 in ([None] if cols is None else [1, 10, 100]):
        p = 1/(1+np.exp(B.off.values*0 + F.pr.values)) if cols is None else oof_by_off(cols, l2)  # reversal: P(Up) falls with pr
        for frm in [180, 210, 240, 270]:
            k, th = fire(p, frm, 270)
            y = B.y.values[k]; won = np.where(p[k] > 0.5, y, 1-y)
            lo, hi = boot_days(won.astype(float), B.day.values[k], reps=400)
            res.append(dict(cand=name, l2=l2, window=f'{frm}-270', n=len(k), perHour=len(k)/HOURS, win=won.mean(), lo=lo, hi=hi,
                            meanOff=B.off.values[k].mean(), th=th, up=np.mean(p[k] > 0.5)))
            print(res[-1], flush=True)
pd.DataFrame(res).to_csv('cv_all.csv', index=False)

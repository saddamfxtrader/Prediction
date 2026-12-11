# Rule 2 (next M5 candle), the final steps, in the order registered before validation:
#   1. the candidate (feature set, l2, window) with the best training OOF win at 4/h whose
#      95% day-bootstrap lower bound is above 50% (cv_all.csv; training days only)
#   2. one logistic model per look of the window, fitted on ALL training days
#   3. from the training OOF probabilities: the quota table (share of decision candles -> the
#      last-look probability that passes that share) and the strong threshold (policy simulated
#      hour by hour: strong at any look, quota at the last look, min 3 / max 5 an hour)
#   4. the validation days (2026-10-15 on), read once: the deployed config as it is
# Writes sim_train.json (model rows, quota table, the strong grid) and prints the report numbers.
#   python3 sim.py bars 100 180-270            the training grid (the chosen candidate: two were
#                                             tied on training days, see the report, section 5)
#   VALIDATE=0.54 python3 sim.py bars 100 180-270   the validation days, once
import sys, json, numpy as np, pandas as pd
from lib2 import *
F = pd.read_pickle('feat2.pkl'); B = pd.read_pickle('base2.pkl')
cv = pd.read_csv('cv_all.csv')
BARS = ['pr','uw','lw','imb','vr','r1','r2','r3','r12','imb1','range1','pos12','m15pos','h1pos']
METER = ['pr','m5_net','m5_fast','m5_vel','m5_up','s_vwap','s_structure','s_flow','s_volume','s_price','s_levels','s_pressure','s_wick','s_momentum',
         'm15_net','m15_fast','m15_up','m1_net','m1_fast','m1_up','iTrend','eTrend','iBos','iChoch','eBos','eChoch','lvl','prev']
ALL = BARS + [c for c in METER if c not in BARS]
SETS = {'bars': BARS, 'meter': METER, 'all': ALL}
ok = cv[(cv.cand != 'reversal') & (cv.lo > 0.5)].sort_values('win', ascending=False)
pick = ok.iloc[0] if len(sys.argv) < 2 else cv[(cv.cand == sys.argv[1]) & (cv.l2 == float(sys.argv[2])) & (cv.window == sys.argv[3])].iloc[0]
cols = SETS[pick.cand]; l2 = float(pick.l2); frm, to = map(int, pick.window.split('-'))
print('pick', dict(pick))
GRID = 15
LOOKS = list(range(frm, to + 1, GRID))
tr = B.train.values
# per look: OOF on training days, a fit on all training days, its prediction on validation days
P = np.full(len(B), np.nan); Pv = np.full(len(B), np.nan); rows = []
for off in LOOKS:
    m = (B.off == off).values
    mt, mv = m & tr, m & ~tr
    X = F.loc[mt, cols].values.astype(float); y = B.y.values[mt]
    P[mt] = oof(X, y, B.day.values[mt], l2=l2)
    mu = X.mean(0); sd = X.std(0); sd = np.where(sd < 1e-6, np.inf, sd)
    w = fitlog((X - mu) / sd, y, l2)
    raw = w[1:] / sd; b0 = w[0] - np.sum(w[1:] * mu / sd)
    Pv[mv] = 1 / (1 + np.exp(-(b0 + F.loc[mv, cols].values.astype(float) @ raw)))
    rows.append({'toSec': off, 'intercept': float(b0), 'weights': {c: float(x) for c, x in zip(cols, raw)}})
B['p'] = np.where(tr, P, Pv)
B['prob'] = np.maximum(B.p, 1 - B.p)
last = B[(B.off == to) & tr]
SHARES = [0.02, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9]
table = [[s, float(np.quantile(last.prob, 1 - s))] for s in SHARES]
def thr_share(share):
    if not share > 0: return table[0][1]
    if share >= 1: return 0.5
    if share <= table[0][0]: return table[0][1]
    for i in range(1, len(table)):
        s1, p1 = table[i]
        if share <= s1:
            s0, p0 = table[i-1]; return p0 + (share - s0) / (s1 - s0) * (p1 - p0)
    return 0.5
def simulate(D, strong, minH=3, maxH=5):
    D = D[D.off.isin(LOOKS)].sort_values(['m5', 'off'])
    out = []; count = {}
    for m5, g in D.groupby('m5', sort=True):
        target = m5 + 300000; h = target // 3600000; slot = (target % 3600000) // 300000
        c = count.get(h, 0)
        if c >= maxH: continue
        need = max(0, minH - c); left = 12 - slot
        for off, p, prob, y in zip(g.off.values, g.p.values, g.prob.values, g.y.values):
            last_look = off >= to
            th = (min(strong, thr_share(need / left)) if need > 0 else strong) if last_look else strong
            if prob >= th:
                side = 1 if p >= 0.5 else 0
                out.append(dict(m5=m5, target=target, hour=h, off=off, p=p, prob=prob, won=int(side == y), up=side,
                                tier='strong' if prob >= strong else 'quota', forced=bool(last_look and need >= left), day=m5 // 86400000,
                                pr=g.pr.values[0] if 'pr' in g else 0))
                count[h] = c + 1
                break
    S = pd.DataFrame(out)
    hours = D.m5.floordiv(3600000).nunique()
    per = S.groupby('hour').size().reindex(sorted(set((D.m5 + 300000) // 3600000)), fill_value=0)
    return S, hours, per
def report(S, hours, per, tag):
    lo, hi = boot_days(S.won.values.astype(float), S.day.values, reps=1000)
    st, qu = S[S.tier == 'strong'], S[S.tier == 'quota']
    r = dict(tag=tag, n=len(S), perHour=len(S) / hours, win=S.won.mean(), lo=lo, hi=hi,
             strongN=len(st), strongPerHour=len(st) / hours, strongWin=st.won.mean() if len(st) else None,
             quotaN=len(qu), quotaWin=qu.won.mean() if len(qu) else None, forcedN=int(S.forced.sum()),
             forcedWin=S[S.forced].won.mean() if S.forced.any() else None,
             hoursLt3=float((per < 3).mean()), hours5=float((per == 5).mean()), meanOff=S.off.mean(), up=S.up.mean())
    if len(st) > 20: r['strongLo'], r['strongHi'] = boot_days(st.won.values.astype(float), st.day.values, reps=1000)
    print({k: (round(v, 4) if isinstance(v, float) else v) for k, v in r.items()}, flush=True)
    return r
B['pr'] = F.pr.values
T = B[tr]
import os
if os.environ.get('VALIDATE'):
    strong = float(os.environ['VALIDATE'])
    V = B[~tr]
    S, hours, per = simulate(V, strong)
    r = report(S, hours, per, f'VALIDATION strong={strong}')
    # baselines on the same validation days: the simple reversal at the same moments, and at the last look
    yv = np.where(S.won == 1, S.up, 1 - S.up)
    rev = np.where(S.pr > 0, 0, 1); r['simpleSameMoments'] = float(np.mean((rev == yv)[S.pr != 0]))
    r['agreeSimple'] = float(np.mean((rev == S.up)[S.pr != 0]))
    Lv = V[V.off == to]; yl = Lv.y.values; rl = np.where(Lv.pr > 0, 0, 1)
    r['reversalAllLastLook'] = float(np.mean((rl == yl)[Lv.pr.values != 0]))
    r['upShareTargets'] = float(Lv.y.mean())
    r['days'] = int(V.day.nunique()); r['from'] = str(pd.to_datetime(V.m5.min(), unit='ms')); r['to'] = str(pd.to_datetime(V.m5.max(), unit='ms'))
    r['perHourDist'] = per.value_counts().sort_index().to_dict()
    r['byMonth'] = S.groupby(pd.to_datetime(S.m5, unit='ms').dt.strftime('%Y-%m')).won.agg(['size', 'mean']).round(4).to_dict('index')
    r['bySession'] = S.groupby(((S.m5 // 3600000) % 24) // 8).won.agg(['size', 'mean']).round(4).to_dict('index')
    print(json.dumps(r, default=float, indent=1))
    json.dump({'strong': strong, 'validation': r}, open('sim_val.json', 'w'), default=float, indent=1)
    S.to_csv('val_signals.csv', index=False)
    sys.exit(0)
grid = []
for strong in ([float(x) for x in os.environ["GRID"].split(",")] if os.environ.get("GRID") else [0.52, 0.525, 0.53, 0.535, 0.54, 0.545, 0.55, 0.56, 0.57, 0.58, 0.59, 0.60, 0.62, 0.64]):
    S, hours, per = simulate(T, strong)
    grid.append(report(S, hours, per, f'train strong={strong}'))
json.dump({'pick': {k: (v.item() if hasattr(v, 'item') else v) for k, v in dict(pick).items()}, 'looks': LOOKS, 'cols': cols,
           'table': table, 'model': rows, 'grid': grid}, open('sim_train.json', 'w'), default=float, indent=1)
print('table', [[s, round(p, 4)] for s, p in table])

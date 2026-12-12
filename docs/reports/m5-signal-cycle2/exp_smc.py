# Cycle 2, the SMC family (ledger hypothesis: a signal against SMC E/I loses more), pre-registered:
#   S1  no signal while the SMC internal (I) trend of the decision candle opposes it (a forced one excepted: the hourly minimum)
#   S2  the same with the external (E) trend
#   S3  a forced signal takes the I trend's side (when it has one) instead of the model's
# Selection on Jan 2 - May 31 (as exp.py); only a candidate that beats K0 there is read once on Oct 15 - Dec 11.
import sys, os, json
sys.path.insert(0, os.path.dirname(__file__))
import numpy as np, pandas as pd
from lib import *
W = sys.argv[1]
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..')
cfg = load_config(os.path.join(ROOT, 'src', 'config.js'))
D = pd.read_pickle(os.path.join(W, 'feat.pkl'))
M = pd.read_csv(os.path.join(W, 'smc.csv')).set_index('m5')
D['iT'] = M.iTrend.reindex(D.m5.values).fillna(0).values
D['eT'] = M.eTrend.reindex(D.m5.values).fillna(0).values
D['p'] = prob_up(D, cfg['model'])
SEL = (D.day >= day_of('2026-01-02')) & (D.day < day_of('2026-06-01'))
VAL = (D.day >= day_of('2026-10-15')) & (D.day < day_of('2026-12-12'))

def simulate_v(E, strong, table, veto=None, forced_side=None, minH=3, maxH=5, to=270):
    E = E[E.off.isin(LOOKS)].sort_values(['m5', 'off'])
    m5 = E.m5.values; off = E.off.values; p = E.p.values; y = E.y.values; iT = E.iT.values; eT = E.eT.values; tie = E.tie.values
    starts = np.flatnonzero(np.r_[True, m5[1:] != m5[:-1]]); ends = np.r_[starts[1:], len(m5)]
    out = []; count = {}
    for a, b in zip(starts, ends):
        target = m5[a] + 300000; h = target // 3600000; slot = (target % 3600000) // 300000
        c = count.get(h, 0)
        if c >= maxH: continue
        need = max(0, minH - c); left = 12 - slot
        for i in range(a, b):
            prob = max(p[i], 1 - p[i]); last = off[i] >= to
            th = (min(strong, thr_share(need / left, table)) if need > 0 else strong) if last else strong
            if prob < th: continue
            forced = bool(last and need >= left)
            side = 1 if p[i] >= 0.5 else 0
            if forced and forced_side is not None:
                s2 = forced_side(i, iT, eT)
                if s2 is not None: side = s2
            if not forced and veto is not None and veto(i, side, iT, eT): continue
            won = int(side == y[i])
            out.append((i, m5[a], target, h, off[i], p[i], prob, won, side, 'strong' if prob >= strong else 'quota', forced))
            count[h] = c + 1
            break
    S = pd.DataFrame(out, columns=['i', 'm5', 'target', 'hour', 'off', 'p', 'prob', 'won', 'up', 'tier', 'forced'])
    S['day'] = S.m5 // DAY; S['pr'] = E.pr.values[S.i.values]
    S['iT'] = iT[S.i.values]; S['eT'] = eT[S.i.values]
    hours = np.unique((m5 + 300000) // 3600000)
    return S, S.groupby('hour').size().reindex(hours, fill_value=0)
opp = lambda side, t: t != 0 and (t > 0) != (side == 1)
CANDS = {
    'K0': {},
    'S1': dict(veto=lambda i, side, iT, eT: opp(side, iT[i])),
    'S2': dict(veto=lambda i, side, iT, eT: opp(side, eT[i])),
    'S3': dict(forced_side=lambda i, iT, eT: (1 if iT[i] > 0 else 0) if iT[i] != 0 else None),
}
def run(name, mask, tag):
    S, per = simulate_v(D[mask], cfg['strong'], cfg['table'], **CANDS[name])
    r = summarize(S, per, f'{name} {tag}')
    for k in ('iT', 'eT'):
        ag = S[(S[k] != 0) & ((S[k] > 0) == (S.up == 1))]; op = S[(S[k] != 0) & ((S[k] > 0) != (S.up == 1))]
        r[f'{k}_agree'] = f'{len(ag)}:{ag.won.mean():.4f}'; r[f'{k}_oppose'] = f'{len(op)}:{op.won.mean():.4f}'
    print(fmt(r), flush=True)
    return r
res = {'sel': {name: run(name, SEL, 'select Jan2-May31') for name in CANDS}}
best = max(['S1', 'S2', 'S3'], key=lambda k: res['sel'][k]['win'])
if res['sel'][best]['win'] > res['sel']['K0']['win'] and os.environ.get('VALIDATE'):
    res['val'] = {name: run(name, VAL, 'VALIDATION Oct15-Dec11') for name in ['K0', best]}
json.dump(res, open(os.path.join(W, 'exp_smc.json'), 'w'), default=float, indent=1)
print('best on selection:', best)

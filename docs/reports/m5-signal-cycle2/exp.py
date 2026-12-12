# Cycle 2 candidates (pre-registered; docs/reports/m5-signal-cycle2.md). Run from the folder holding
# build.py / feat.py output:  python3 exp.py WORKDIR   (then VALIDATE=<name> python3 exp.py WORKDIR, once)
#   K0  deployed rule (SIGNAL as in src/config.js)
#   K1  deployed weights; per look the intercept re-set so that, at the train mean of the
#       symmetric inputs (vr, range1, uw+lw), P(Up) = (1 - tie rate) / 2: no drift, only the tie rule
#   K2  mirror-symmetric refit on the train days (Jun 1 - Oct 14): every look's data plus its mirror
#       image (price moves negated, wicks swapped, colour flipped); offset = logit((1 - tie)/2)
#   K3  deployed rule, at most 7 an hour (user's ceiling) instead of 5
#   K4  the better of K1/K2 with at most 7 an hour (only if both it and K3 beat K0)
# Each candidate's quota table = the train days' last-look probabilities (13 shares, as before);
# strong stays 0.54. Selection: the Jan 2 - May 31 days (no candidate was fitted on them).
# The newest days (Oct 15 - Dec 11) are read once, for the chosen one and K0 (VALIDATE=1).
import sys, os, json
sys.path.insert(0, os.path.dirname(__file__))
import numpy as np, pandas as pd
from lib import *
W = sys.argv[1]
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..')
cfg = load_config(os.path.join(ROOT, 'src', 'config.js'))
D = pd.read_pickle(os.path.join(W, 'feat.pkl'))
TR = (D.day >= day_of('2026-06-01')) & (D.day < day_of('2026-10-15'))
SEL = (D.day >= day_of('2026-01-02')) & (D.day < day_of('2026-06-01'))
VAL = (D.day >= day_of('2026-10-15')) & (D.day < day_of('2026-12-12'))
FWD = (D.target >= pd.Timestamp('2026-12-11T21:15Z').value // 10**6) & (D.target <= pd.Timestamp('2026-12-12T03:45Z').value // 10**6)
SHARES = [0.02, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9]
tie = D.loc[TR & (D.off == 270), 'tie'].mean()
off0 = np.log((1 - tie) / 2 / (1 - (1 - tie) / 2))
print('train tie rate', round(tie, 5), 'offset', round(off0, 5))
SYM = ['vr', 'range1']
def table_of(rows):
    L = D[TR & (D.off == 270)]
    p = prob_up(L, rows); prob = np.maximum(p, 1 - p)
    return [[s, float(np.quantile(prob, 1 - s))] for s in SHARES]
# K1
k1 = []
for r in cfg['model']:
    w = r['weights']; L = D[TR & (D.off == r['toSec'])]
    sym = w.get('vr', 0) * L.vr + w.get('range1', 0) * L.range1 + (w.get('uw', 0) + w.get('lw', 0)) / 2 * (L.uw + L.lw)
    k1.append({'toSec': r['toSec'], 'intercept': float(off0 - sym.mean()), 'weights': dict(w)})
# K2: mirror augmentation. Antisymmetric inputs negate; uw <-> lw swap; vr, range1 unchanged (and,
# under the symmetry, weigh nothing: dropped). The fit has no free intercept: the offset is fixed.
ANTI = ['pr', 'imb', 'r1', 'r2', 'r3', 'r12', 'imb1', 'pos12', 'm15pos', 'h1pos']
def mirror_fit(off, l2=100.0):
    L = D[TR & (D.off == off)]
    X = L[FEAT].copy(); M = X.copy()
    for c in ANTI: M[c] = -M[c]
    M['uw'], M['lw'] = X['lw'].values, X['uw'].values
    y = L.y.values; ym = np.where(L.tie.values, 0, 1 - y)   # a tie is Down in both images
    cols = ANTI + ['uw', 'lw']
    XX = np.vstack([X[cols].values, M[cols].values]); yy = np.r_[y, ym]
    sd = XX.std(0)                                          # mean 0 by construction (antisymmetric / swapped pair)
    # fit with the offset fixed: solve on z with an intercept column held at off0 via an offset term
    Z = XX / sd
    w = np.zeros(Z.shape[1]); R = l2 * np.eye(len(w))
    for _ in range(50):
        p = 1 / (1 + np.exp(-(off0 + Z @ w))); g = Z.T @ (p - yy) + R @ w; H = (Z.T * (p * (1 - p))) @ Z + R
        d = np.linalg.solve(H, g); w -= d
        if np.abs(d).max() < 1e-10: break
    raw = w / sd
    return {'toSec': off, 'intercept': float(off0), 'weights': {c: float(x) for c, x in zip(cols, raw)}}
k2 = [mirror_fit(o) for o in LOOKS]
CANDS = {
    'K0': dict(rows=cfg['model'], table=cfg['table'], maxH=5),
    'K0t': dict(rows=cfg['model'], table=table_of(cfg['model']), maxH=5),   # check only: the table recomputed in-sample
    'K1': dict(rows=k1, table=table_of(k1), maxH=5),
    'K2': dict(rows=k2, table=table_of(k2), maxH=5),
    'K3': dict(rows=cfg['model'], table=cfg['table'], maxH=7),
}
def run(name, mask, tag, boot=True):
    c = CANDS[name]; E = D[mask].copy(); E['p'] = prob_up(E, c['rows'])
    S, per = simulate(E, cfg['strong'], c['table'], maxH=c['maxH'])
    r = summarize(S, per, f'{name} {tag}', boot=boot)
    # the simple rule (reversal of the running candle) at the same moments, and at 270 s on every candle
    nz = S.pr.values != 0
    yv = np.where(S.won == 1, S.up, 1 - S.up)
    r['simpleSame'] = float(np.mean((np.where(S.pr > 0, 0, 1) == yv)[nz]))
    L = E[E.off == 270]; nzl = L.pr.values != 0
    r['simple270'] = float(np.mean((np.where(L.pr > 0, 0, 1) == L.y.values)[nzl]))
    print(fmt(r), flush=True)
    return r, S, per
out = {'tie': tie, 'offset': off0, 'k1': k1, 'k2': k2, 'tables': {k: v['table'] for k, v in CANDS.items()}, 'sel': {}, 'train': {}}
if not os.environ.get('VALIDATE'):
    for name in CANDS:
        out['train'][name] = run(name, TR, 'train', boot=False)[0]
    for name in CANDS:
        out['sel'][name] = run(name, SEL, 'select Jan2-May31')[0]
    # K4: the better of K1 / K2 with 7 an hour, if it and K3 both beat K0 on the selection days
    s = out['sel']; best = max(['K1', 'K2'], key=lambda k: s[k]['win'])
    if s[best]['win'] > s['K0']['win'] and s['K3']['win'] > s['K0']['win']:
        CANDS['K4'] = dict(CANDS[best], maxH=7); out['sel']['K4'] = run('K4', SEL, 'select Jan2-May31')[0]
    json.dump(out, open(os.path.join(W, 'exp_select.json'), 'w'), default=float, indent=1)
else:
    pick = os.environ['VALIDATE']
    if pick == 'K4':
        sel = json.load(open(os.path.join(W, 'exp_select.json')))['sel']
        best = max(['K1', 'K2'], key=lambda k: sel[k]['win']); CANDS['K4'] = dict(CANDS[best], maxH=7)
    res = {}
    for name in ['K0', pick]:
        r, S, per = run(name, VAL, 'VALIDATION Oct15-Dec11'); res[name] = r
        S.to_csv(os.path.join(W, f'val_{name}.csv'), index=False)
        res[name]['perHourDist'] = per.value_counts().sort_index().to_dict()
        res[name]['fwd'] = run(name, FWD, 'export 12-11 21:15 .. 12-12 03:45', boot=False)[0]
    json.dump(res, open(os.path.join(W, 'exp_val.json'), 'w'), default=float, indent=1)

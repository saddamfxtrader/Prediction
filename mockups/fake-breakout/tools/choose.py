"""mockups/fake-breakout/tools/choose.py : learnt on January 2024 - June 2025, compared on July - December 2025 (the final months are not read): is there anything beyond the distance? -> data/choose.json"""
import sys, json, numpy as np; sys.path.insert(0, __file__.rsplit('/', 2)[0]); from lib.past import *
from sklearn.ensemble import HistGradientBoostingClassifier; from sklearn.linear_model import LogisticRegression; from sklearn.metrics import roc_auc_score
knots = [0.03, 0.08, 0.15, 0.3, 0.5, 0.8, 1.2, 2.0]
def base(z): q = np.log(np.maximum(z, 0.003)); return np.stack([q] + [np.maximum(q - np.log(t), 0) for t in knots], 1)
def pick(X, let): return [i for n, i in NAMES.items() if n[0] in let]
out = {}
for ages in ((0,), (0, 1, 2, 3, 4, 5)):
    Xa, ya, Ia = table(breaks(range(0, 18)), ages); Xb, yb, Ib = table(breaks(range(18, 24)), ages); held = Ib[:, 2] == 1; Xb, yb, Ib = Xb[held], yb[held], Ib[held]; day = (Ib[:, 0] // 288).astype(int); iz = NAMES['A z']; ia = NAMES['A age']
    print('\nages', ages, 'learnt from', len(ya), 'stay', round(ya.mean(), 3), '| compared on', len(yb), 'stay', round(yb.mean(), 3))
    for t in (0.05, 0.1, 0.2, 0.3, 0.5, 0.8, 1.2): m = np.abs(np.log(Xb[:, iz] / t)) < 0.2; print(f'  z {t}: stay {yb[m].mean():.2f} ({m.sum()})', end='')
    print(); P = {}; mu, sd = Xa.mean(0), Xa.std(0) + 1e-9; Z = lambda X: np.clip((X - mu) / sd, -4, 4)
    for name, let in (('A', 'A'), ('B', 'AB'), ('C', 'ABC'), ('D', 'ABCD')):
        cols = [i for i in pick(Xa, let) if i != iz and (len(ages) > 1 or i != ia)]; G = lambda X: np.concatenate([base(X[:, iz]), Z(X)[:, cols]] + ([Z(X)[:, [ia]] * base(X[:, iz])[:, :1]] if len(ages) > 1 else []), 1)
        lo = LogisticRegression(C=0.05, max_iter=3000).fit(G(Xa), ya); P['lin ' + name] = lo.predict_proba(G(Xb))[:, 1]
        c2 = pick(Xa, let); P['tree ' + name] = np.mean([HistGradientBoostingClassifier(max_depth=3, learning_rate=0.04, max_iter=150 if len(ages) == 1 else 250, min_samples_leaf=200, l2_regularization=20, random_state=i).fit(Xa[:, c2], ya).predict_proba(Xb[:, c2])[:, 1] for i in range(3)], 0)
        if name == 'D' and len(ages) == 1: w = lo.coef_[0][len(knots) + 1:]; print('  the largest weights:', ', '.join(f'{sorted(NAMES)[cols[j]]} {w[j]:+.2f}' for j in np.argsort(-np.abs(w))[:14]))
    rng = np.random.default_rng(3); days = np.unique(day); at = np.searchsorted(days, day); n = np.bincount(at); pickd = rng.integers(0, len(days), (1000, len(days))); ref = (P['lin A'] - yb) ** 2; res = {}
    for q, p in P.items():
        gain = ref - (p - yb) ** 2; b = np.sort(np.bincount(at, gain)[pickd].sum(1) / n[pickd].sum(1)); e = np.log(p / (1 - p)) - np.log(P['lin A'] / (1 - P['lin A'])); t1, t2 = np.quantile(e, [1 / 3, 2 / 3]); r = yb - P['lin A']; third = r[e >= t2].mean() - r[e <= t1].mean() if q != 'lin A' else 0
        res[q] = [round(float(((p - yb) ** 2).mean()), 5), round(float(gain.mean()), 5), round(float(b[24]), 5), round(float(b[974]), 5), round(float(roc_auc_score(yb, p)), 4), round(100 * float(third), 1)]; print(f'  {q:7s} brier {res[q][0]}  better by {res[q][1]:+} [{res[q][2]:+}, {res[q][3]:+}]  auc {res[q][4]}  thirds {res[q][5]:+}')
    out[f'ages {ages[0]}-{ages[-1]}'] = {'learnt from': len(ya), 'compared on': len(yb), 'stay': round(float(yb.mean()), 4), 'models: brier, better than the distance by, 95% limits, auc, thirds': res}
json.dump(out, open(HERE / 'data/choose.json', 'w'), indent=1)

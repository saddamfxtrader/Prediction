"""How much there is to find at all: boosted trees and a logistic regression told everything at once, one learning year left out at a time (AUC: 0.5 = a coin).
Not a candidate for the app.   python tools/ceiling.py   (numpy, scikit-learn; after tools/ceiling.mjs) -> data/ceiling.json"""
import json, os
os.environ["OMP_NUM_THREADS"] = "1"  # four processes, one thread each
import numpy as np
from concurrent.futures import ProcessPoolExecutor
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import QuantileTransformer
from sklearn.impute import SimpleImputer
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
meta = json.load(open(f'{root}/.work/ceiling.json')); D = np.fromfile(f'{root}/.work/ceiling.f64').reshape(len(meta['names']), meta['n'])
y, year, day = D[0], D[1], D[2]; col = lambda *s: D[[i for i, n in enumerate(meta['names']) if n.split('.')[0] in s]].T
SETS = {'price and RSI only': ('known',), '+ price twin': ('known', 'twin'), '+ shuffled volume': ('known', 'shuffled'), '+ spot volume': ('known', 'spot'), '+ spot and futures volume': ('known', 'spot', 'futures'), 'spot volume alone': ('spot',)}
def fold(a):
    name, model, q = a; X = col(*SETS[name]); tr, te = year != q, year == q
    if model == 'trees':
        p = np.mean([HistGradientBoostingClassifier(max_iter=120, learning_rate=0.03, max_leaf_nodes=8, min_samples_leaf=200, l2_regularization=50, max_features=0.3, random_state=s).fit(X[tr], y[tr]).predict_proba(X[te])[:, 1] for s in range(4)], axis=0)
    else:
        m = make_pipeline(SimpleImputer(strategy='median'), QuantileTransformer(output_distribution='normal', n_quantiles=200), LogisticRegression(C=0.003, max_iter=500)); p = m.fit(X[tr], y[tr]).predict_proba(X[te])[:, 1]
    return name, model, q, p
if __name__ == '__main__':
    jobs = [(n, m, q) for n in SETS for m in ('trees', 'logistic') for q in np.unique(year)]; P = {}
    with ProcessPoolExecutor(4) as ex:
        for n, m, q, p in ex.map(fold, jobs): P[(n, m, q)] = p
    out = {}; rng = np.random.default_rng(1); score = {}
    for m in ('trees', 'logistic'):
        out[m] = {}
        for n in SETS:
            r = np.empty(len(y))
            for q in np.unique(year): r[year == q] = P[(n, m, q)].argsort().argsort() / (year == q).sum()
            score[(m, n)] = r; top = r >= 0.6
            out[m][n] = {'AUC': round(float(roc_auc_score(y, r)), 4), 'by year': [round(float(roc_auc_score(y[year == q], r[year == q])), 3) for q in np.unique(year)], 'best 40 % minus the rest, points': round(100 * float(y[top].mean() - y[~top].mean()), 2)}
        days = np.unique(day); idx = {d: np.flatnonzero(day == d) for d in days}; diff = {n: [] for n in SETS if n.startswith('+')}
        for _ in range(200):
            pick = np.concatenate([idx[d] for d in rng.choice(days, len(days))]); b = roc_auc_score(y[pick], score[(m, 'price and RSI only')][pick])
            for n in diff: diff[n].append(roc_auc_score(y[pick], score[(m, n)][pick]) - b)
        for n in diff: out[m][n]['AUC more than price and RSI only, 95 %'] = [round(float(v), 4) for v in np.percentile(diff[n], [2.5, 97.5])]
    json.dump(out, open(f'{root}/data/ceiling.json', 'w'), indent=1); print(json.dumps(out, indent=1))

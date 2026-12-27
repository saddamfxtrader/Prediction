"""The weights, learnt once: BTC (to 13 July 2026), ETH, SOL and XRP (to June 2026), every M5 close. A logistic regression on the 3 x 144 patterns and the 27 sizes, pulled hard to nothing (C .003), so that a pattern that came seldom weighs little. Learnt on earlier days and read on later ones it said more than
came true, by a factor of 1 / HONEST: every weight is multiplied by HONEST, and the sum is the log-odds that the next M5 candle closes up. In: the features of tools/shapes.py (one .npz a coin). -> data/weights.json (ten-thousandths)
python learn.py features KLINES OUT | look OUT -> data/look.json | weights OUT    (needs scikit-learn; KLINES: Binance's own months of 1m candles; BTC from ../close-odds/tools/days.py, 2 January 2025 to 13 July 2026)"""
import sys, os, io, json, zipfile, datetime as dt, numpy as np; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from shapes import group, read, heat; from concurrent.futures import ProcessPoolExecutor; from scipy import sparse as sp; from sklearn.linear_model import LogisticRegression
HONEST = .63; COINS = ('BTC', 'ETH', 'SOL', 'XRP')
def matrix(C, Z): n = len(C); return sp.hstack([sp.csr_matrix((np.ones(3 * n, np.float32), (C + np.array([0, 144, 288])).ravel(), np.arange(0, 3 * n + 1, 3)), (n, 432)), sp.csr_matrix(Z)]).tocsr()
HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); QUARTERS = (181, 273, 365, 455, 560); BAR, STRONG = .10, .16
def features(q):
    """One row an M5 close: day (from 1 January 2025), the 3 patterns, the 27 sizes, the heat, and what the next M5 candle did (y5: from the price 5 seconds after the close)."""
    s, src, out = q; late = {}
    if s == 'BTC':
        a, b = dt.date(2025, 1, 2), dt.date(2026, 7, 13); S = np.concatenate([np.load(f'{HERE}/../close-odds/.data/days/{a + dt.timedelta(i)}.npy') for i in range((b - a).days + 1)]).astype(np.float64) / 100; X = S.reshape(-1, 12, 4); m1 = X[:, 0, 0], X[:, :, 1].max(1), X[:, :, 2].min(1), X[:, -1, 3]; off = 1
    else:
        K = []
        for m in range(18): z = zipfile.ZipFile(f'{src}/{s}USDT-1m-{2025 + m // 12}-{m % 12 + 1:02d}.zip'); K.append(np.loadtxt(io.BytesIO(z.read(z.namelist()[0])), delimiter=',', usecols=(0, 1, 2, 3, 4)))
        K = np.concatenate(K); u = np.where(K[:, 0] > 1e14, K[:, 0] / 1000, K[:, 0]); assert np.all(np.diff(u) == 60000), s; m1 = tuple(K[:, q] for q in range(1, 5)); off = 0
    i, C, Z = read(m1); i, C, Z = i[:-1], C[:-1], Z[:-1]; o, h, l, c = group(m1, 5)
    if s == 'BTC':
        for d in (5, 30, 60, 120): late[f'y{d}'] = S[(i + 1) * 60 + 59, 3] - S[(i + 1) * 60 + d // 5, 0]
    np.savez(f'{out}/f_{s}USDT.npz', day=i // 288 + off, C=C, Z=Z.astype(np.float32), H=np.nan_to_num(heat(m1[3])[(i + 1) * 5 - 1]), y=c[i + 1] - o[i + 1], **late); return s, len(i)
def band(h, d, seed=1):
    """%, its 95 % range by days drawn again, times."""
    if not len(h): return None
    u, j = np.unique(d, return_inverse=True); r = np.random.default_rng(seed).integers(0, len(u), (2000, len(u))); w, c = np.bincount(j, h), np.bincount(j); q = 100 * w[r].sum(1) / c[r].sum(1); return [*(round(float(x), 1) for x in (100 * np.mean(h), *np.quantile(q, (.025, .975)))), len(h)]
def quarter(q):
    """Learnt on every day before a, read on BTC from a to z."""
    a, z, folder = q; X, L = [], []
    for s in COINS: f = np.load(f'{folder}/f_{s}USDT.npz'); g = (f['day'] < a) & (f['y'] != 0); X.append(matrix(f['C'][g], f['Z'][g])); L.append(f['y'][g] > 0)
    m = LogisticRegression(C=.003, max_iter=200, tol=1e-6).fit(sp.vstack(X).tocsr(), np.concatenate(L)); f = np.load(f'{folder}/f_BTCUSDT.npz'); g = (f['day'] >= a) & (f['day'] < z); return m.decision_function(matrix(f['C'][g], f['Z'][g])) * HONEST, *(f[k][g] for k in ('day', 'H', 'y', 'y5', 'y30', 'y60', 'y120'))
if __name__ == '__main__' and sys.argv[1] == 'features':
    with ProcessPoolExecutor(4) as ex: print(list(ex.map(features, [(s, *sys.argv[2:4]) for s in COINS])))
if __name__ == '__main__' and sys.argv[1] == 'look':
    with ProcessPoolExecutor(4) as ex: R = list(ex.map(quarter, [(a, z, sys.argv[2]) for a, z in zip(QUARTERS, QUARTERS[1:])]))
    s, d, H, y, y5, y30, y60, y120 = (np.concatenate(k) for k in zip(*R)); hit = lambda g, y=y: band(((s > 0) == (y > 0))[g & (y != 0)].astype(float), d[g & (y != 0)]); on = np.abs(s) >= BAR; hot = np.abs(H) >= 1; same = np.sign(s) == -np.sign(H)
    out = {'about': 'BTC, learnt on earlier days, read on later ones: these days were looked at while the build was chosen, so this is no test', 'every candle': hit(s != 0), 'speaking': hit(on), 'a day': round(on.sum() / len(np.unique(d)), 1), 'strong': hit(np.abs(s) >= STRONG), 'strong a day': round((np.abs(s) >= STRONG).sum() / len(np.unique(d)), 1), 'late': {'5 s': hit(on, y5), '30 s': hit(on, y30), '60 s': hit(on, y60), '120 s': hit(on, y120)}, 'up, down': [hit(on & (s > 0)), hit(on & (s < 0))], 'Overheat silent': hit(on & ~hot), 'Overheat the same side': hit(on & hot & same), 'Overheat alone': band((np.sign(y) == -np.sign(H))[hot & ~(on & same) & (y != 0)].astype(float), d[hot & ~(on & same) & (y != 0)]), 'by quarter': [hit(on & (d >= a) & (d < z)) for a, z in zip(QUARTERS, QUARTERS[1:])], 'said and was': [[round(float(100 / (1 + np.exp(-np.abs(s[g]).mean()))), 1), *hit(g)] for lo, hi in ((0, .05), (.05, .1), (.1, .13), (.13, .16), (.16, .2), (.2, 9)) for g in [(np.abs(s) >= lo) & (np.abs(s) < hi)]]}
    json.dump(out, open(f'{HERE}/data/look.json', 'w'), indent=1); print(json.dumps(out))
if __name__ == '__main__' and sys.argv[1] == 'weights':
    X, L = [], []
    for s in COINS: f = np.load(f'{sys.argv[2]}/f_{s}USDT.npz'); g = f['y'] != 0; X.append(matrix(f['C'][g], f['Z'][g])); L.append(f['y'][g] > 0)
    X = sp.vstack(X).tocsr(); m = LogisticRegression(C=.003, max_iter=200, tol=1e-6).fit(X, np.concatenate(L)); w = np.round(m.coef_[0] * HONEST * 1e4).astype(int); came = np.asarray(X[:, :432].sum(0)).ravel().astype(int); b = int(round(m.intercept_[0] * HONEST * 1e4))
    out = {'about': 'log-odds x 10000 that the next M5 candle closes up; sum of base, one pattern each of M1, M5 and M15, and the sizes', 'learnt from': {'candles': int(X.shape[0]), 'coins': COINS, 'to': '2026-07-13 (BTC), 2026-06-30'}, 'base': b, 'patterns': {t: w[144 * k:144 * k + 144].tolist() for k, t in enumerate(('M1', 'M5', 'M15'))}, 'sizes': {t: w[432 + 9 * k:441 + 9 * k].tolist() for k, t in enumerate(('M1', 'M5', 'M15'))}, 'came': {t: came[144 * k:144 * k + 144].tolist() for k, t in enumerate(('M1', 'M5', 'M15'))}}
    json.dump(out, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../data/weights.json'), 'w'), separators=(',', ':')); print(b, [np.abs(w[144 * k:144 * k + 144]).max() for k in range(3)], w[432:], [int((came[144 * k:144 * k + 144] > 0).sum()) for k in range(3)], [int((came[144 * k:144 * k + 144] >= 200).sum()) for k in range(3)])

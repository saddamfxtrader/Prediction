"""python3 -I tools/check.py : the number of tools/measure.mjs once more by another way (numpy's eigenvalues), and what explains it → data/check.json"""
import json, os
from math import comb
import numpy as np
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); V = json.load(open(f'{HERE}/.data/votes.json')); A = json.load(open(f'{HERE}/data/result.json')); nos = V['nos']; n = len(nos); out = {}
price = [nos.index(x) for x in (1, 2, 3, 4, 10)]
for y in ('2025', '2026'):
    X = np.array([[0 if v is None else v for v in r] for r in V[y]], float); R = np.eye(n)
    for a in range(n):
        for b in range(a):
            k = (X[:, a] != 0) & (X[:, b] != 0); R[a, b] = R[b, a] = np.corrcoef(X[k, a], X[k, b])[0, 1]
    e = np.linalg.eigvalsh(R); own = e.sum() ** 2 / (e ** 2).sum(); known = (X != 0).sum(1); F = X[known >= 20]; lead = F.sum(1); top = np.maximum((F > 0).sum(1), (F < 0).sum(1))
    # were every vote its own, each with its own habit (its share of BUY): how often would a card have 15 or more?
    rng = np.random.default_rng(1); p = np.array([(X[:, a] > 0).sum() / (X[:, a] != 0).sum() for a in range(n)]); C = (rng.random((200000, n)) < p).sum(1)
    P5 = X[:, price]; one = np.abs(P5.sum(1)) == 5; both = one & (X.sum(1) != 0)
    out[y] = {'own, by eigenvalues': round(own, 2), 'own, measure.mjs': A[y]['own'], '26 votes at the most (the four not measured all their own)': round(26 ** 2 / ((e ** 2).sum() + 4), 1),
              'a card has 15 or more of 22, %': round(100 * (top >= 15).mean()), 'the same if all were their own, %': round(100 * ((C >= 15) | (C <= n - 15)).mean()), 'and with 22 coins, %': round(100 * 2 * sum(comb(22, k) for k in range(15, 23)) / 2 ** 22),
              'the five of the price all on one side, % of the hours': round(100 * one.mean()), 'then that side leads, %': round(100 * (np.sign(X.sum(1)) == np.sign(P5.sum(1)))[both].mean()), 'five coins all on one side, %': round(100 / 16, 1),
              'pairs 0.5 or more alike': sorted(([nos[b], nos[a], round(R[a, b], 2)] for a in range(n) for b in range(a) if abs(R[a, b]) >= 0.5), key=lambda z: -abs(z[2])), 'BUY less SELL, on the average': round(lead.mean(), 2), 'of it 14 and 33': round(X[:, [nos.index(14), nos.index(33)]].sum(1).mean(), 2)}
json.dump(out, open(f'{HERE}/data/check.json', 'w'), indent=1); print(json.dumps(out, indent=1).replace('\n    ', ' ').replace('\n   ', ' '))

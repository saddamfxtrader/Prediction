"""
python3 -I mockups/touch/tools/learn.py choose | final
The chance to go as far as z times the size within H minutes, from every minute of 2025 at every distance, up and down together (no levels are used): e^-e^(c0 + c1 L + c2 L^2 + c3 L^3), L = ln z, z not under 0.05 nor over 8.
choose: learnt on January to August, looked at on September to December. final: learnt on all of 2025 -> data/model.json
"""
import sys, json, pathlib, numpy as np; HERE = pathlib.Path(__file__).resolve().parent.parent; sys.path.insert(0, str(HERE)); from lib.past import *
Z = np.concatenate([np.arange(0.03, 1, 0.03), np.arange(1, 5.01, 0.1)]); HS = (15, 30, 60); units = {'move': lambda i: size_at(i), 'atr': lambda i: ATR5[i // 5] / C[i - 1]}
def survival(h, a, b, u): up, dn = ahead(h); i = np.arange(a, b - h); r = np.sort(np.concatenate([up[i], dn[i]]) / np.tile(u(i), 2)); return 1 - np.searchsorted(r, Z) / len(r)
def fit(S, d=3): ok = (S > 0.005) & (S < 0.995); return np.polyfit(np.log(Z[ok]), np.log(-np.log(S[ok])), d, w=np.sqrt(S[ok] * (1 - S[ok])))[::-1]
def chance(z, c): l = np.log(np.clip(z, 0.05, 8)); return np.exp(-np.exp(sum(v * l ** k for k, v in enumerate(c))))
if __name__ == '__main__' and sys.argv[1] == 'choose':
    a, b, c = minute(2025, 1), minute(2025, 9), minute(2026, 1)
    for h in HS:
        for n, u in units.items(): S, R = survival(h, a, b, u), survival(h, b, c, u); print(h, 'min', n.ljust(5), 'largest miss in points, by the numbers in the formula:', {d + 1: round(float(100 * np.abs(chance(Z, fit(S, d)) - R)[Z < 3.5].max()), 1) for d in (1, 2, 3)})
if __name__ == '__main__' and sys.argv[1] == 'final':
    a, c = minute(2025, 1), minute(2026, 1); out = {n: {str(h): [float('%.5g' % v) for v in fit(survival(h, a, c, u))] for h in HS} for n, u in units.items()}; g = np.arange(0.01, 8, 0.01)
    for n in out: assert all((np.diff(chance(g, out[n][str(h)])) <= 1e-12).all() for h in HS), 'it must only fall with the distance'
    json.dump(out, open(HERE / 'data/model.json', 'w'), indent=1); print(json.dumps(out))

import numpy as np, pandas as pd
CUT = pd.Timestamp('2026-10-15').value // 10**6 // 86400000   # train: decision days before; validation: on/after
def fitlog(X, y, l2=1.0, it=30, w0=None):
    X = np.column_stack([np.ones(len(X)), X]); w = np.zeros(X.shape[1]) if w0 is None else w0.copy()
    R = l2*np.eye(len(w)); R[0,0] = 1e-6
    for _ in range(it):
        p = 1/(1+np.exp(-(X@w))); g = X.T@(p-y) + R@w; H = (X.T*(p*(1-p)))@X + R; d = np.linalg.solve(H, g); w -= d
        if np.abs(d).max() < 1e-8: break
    return w
def predict(w, X): return 1/(1+np.exp(-(w[0] + X@w[1:])))
def oof(X, y, day, l2=1.0, k=5):
    """day-blocked k-fold out-of-fold P(Up) (contiguous blocks of days)."""
    ud = np.unique(day); blocks = np.array_split(ud, k); p = np.full(len(y), np.nan)
    for b in blocks:
        te = np.isin(day, b); mu = X[~te].mean(0); sd = X[~te].std(0) + 1e-9
        w = fitlog((X[~te]-mu)/sd, y[~te], l2); p[te] = predict(w, (X[te]-mu)/sd)
    return p
def topacc(p, y, share):
    s = np.abs(p - 0.5); th = np.quantile(s, 1 - share); m = s >= th
    won = np.where(p[m] > 0.5, y[m], 1 - y[m]); return won.mean(), m.sum()
def boot_days(won, day, reps=1000, seed=1):
    rng = np.random.default_rng(seed); ud = np.unique(day); pos = {u: np.flatnonzero(day == u) for u in ud}; out = []
    for _ in range(reps): out.append(won[np.concatenate([pos[u] for u in rng.choice(ud, len(ud))])].mean())
    return np.percentile(out, [2.5, 97.5])

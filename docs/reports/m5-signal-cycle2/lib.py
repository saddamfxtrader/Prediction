import json, re
import numpy as np, pandas as pd
FEAT = ['pr', 'uw', 'lw', 'imb', 'vr', 'r1', 'r2', 'r3', 'r12', 'imb1', 'range1', 'pos12', 'm15pos', 'h1pos']
LOOKS = list(range(180, 271, 15))
DAY = 86400000
def day_of(s): return pd.Timestamp(s).value // 10**6 // DAY

def load_config(path):
    """SIGNAL.model, strong, quota from src/config.js (parsed from the text)."""
    t = open(path).read()
    rows = []
    for m in re.finditer(r"\{ toSec: (\d+), intercept: ([-\d.]+), weights: \{([^}]*)\} \}", t):
        w = {k: float(v) for k, v in re.findall(r"(\w+): ([-\d.]+)", m.group(3))}
        rows.append({'toSec': int(m.group(1)), 'intercept': float(m.group(2)), 'weights': w})
    table = [[float(a), float(b)] for a, b in re.findall(r"\[([\d.]+), ([\d.]+)\]", t.split('table: Object.freeze(')[1].split('.map')[0])]
    strong = float(re.search(r"strong: ([\d.]+)", t).group(1))
    return {'model': rows, 'table': table, 'strong': strong, 'minH': 3, 'maxH': 5}

def prob_up(D, rows):
    p = np.full(len(D), np.nan)
    for r in rows:
        m = (D.off == r['toSec']).values
        s = r['intercept'] + sum(r['weights'].get(k, 0) * D.loc[m, k].values for k in FEAT)
        p[m] = 1 / (1 + np.exp(-s))
    return p

def fitlog(X, y, l2=1.0, it=50, intercept=True, sw=None):
    X = np.column_stack([np.ones(len(X)), X]) if intercept else X
    w = np.zeros(X.shape[1]); R = l2 * np.eye(len(w))
    if intercept: R[0, 0] = 1e-6
    sw = np.ones(len(y)) if sw is None else sw
    for _ in range(it):
        p = 1 / (1 + np.exp(-(X @ w))); g = X.T @ (sw * (p - y)) + R @ w; H = (X.T * (sw * p * (1 - p))) @ X + R
        d = np.linalg.solve(H, g); w -= d
        if np.abs(d).max() < 1e-10: break
    return w

def thr_share(share, table):
    if not share > 0: return table[0][1]
    if share >= 1: return 0.5
    if share <= table[0][0]: return table[0][1]
    for i in range(1, len(table)):
        s1, p1 = table[i]
        if share <= s1:
            s0, p0 = table[i - 1]; return p0 + (share - s0) / (s1 - s0) * (p1 - p0)
    return 0.5

def simulate(D, strong, table, minH=3, maxH=5, to=270):
    """The hour's policy as the app runs it (quotaOf with the hour decided from slot 0)."""
    D = D[D.off.isin(LOOKS)].sort_values(['m5', 'off'])
    m5 = D.m5.values; off = D.off.values; p = D.p.values; y = D.y.values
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
            if prob >= th:
                side = 1 if p[i] >= 0.5 else 0
                out.append((i, m5[a], target, h, off[i], p[i], prob, int(side == y[i]), side, 'strong' if prob >= strong else 'quota', bool(last and need >= left)))
                count[h] = c + 1
                break
    S = pd.DataFrame(out, columns=['i', 'm5', 'target', 'hour', 'off', 'p', 'prob', 'won', 'up', 'tier', 'forced'])
    S['day'] = S.m5 // DAY
    S['pr'] = D.pr.values[S.i.values]
    hours = np.unique((m5 + 300000) // 3600000)
    per = S.groupby('hour').size().reindex(hours, fill_value=0)
    return S, per

def wilson(k, n, z=1.96):
    if n == 0: return (np.nan, np.nan)
    ph = k / n; d = 1 + z * z / n; c = ph + z * z / (2 * n); r = z * np.sqrt(ph * (1 - ph) / n + z * z / (4 * n * n))
    return ((c - r) / d, (c + r) / d)

def boot_days(won, day, reps=1000, seed=1):
    rng = np.random.default_rng(seed); ud = np.unique(day); pos = {u: np.flatnonzero(day == u) for u in ud}; out = []
    for _ in range(reps): out.append(won[np.concatenate([pos[u] for u in rng.choice(ud, len(ud))])].mean())
    return np.percentile(out, [2.5, 97.5])

def summarize(S, per, tag='', boot=True):
    st, qu = S[S.tier == 'strong'], S[S.tier == 'quota']; fo = S[S.forced]; nf = qu[~qu.forced]
    r = dict(tag=tag, n=len(S), perHour=len(S) / len(per), win=S.won.mean(),
             strongN=len(st), strongWin=st.won.mean() if len(st) else np.nan,
             quotaNF=len(nf), quotaNFWin=nf.won.mean() if len(nf) else np.nan,
             forcedN=len(fo), forcedWin=fo.won.mean() if len(fo) else np.nan,
             upShare=S.up.mean(), upWin=S[S.up == 1].won.mean(), downWin=S[S.up == 0].won.mean(),
             lt3=int((per < 3).sum()), gt5=int((per > 5).sum()), gt7=int((per > 7).sum()), meanOff=S.off.mean())
    if boot: r['lo'], r['hi'] = boot_days(S.won.values.astype(float), S.day.values)
    return r

def fmt(r):
    return ' '.join(f"{k}={v:.4f}" if isinstance(v, float) else f"{k}={v}" for k, v in r.items())

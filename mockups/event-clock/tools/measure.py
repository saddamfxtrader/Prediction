"""python -I mockups/event-clock/tools/measure.py [choose | final KIND …] : PLAN.md's measure. choose: every kind on 2024 and 2025 → data/choose.json. final: once, on 1 January to 13 July 2026, only the kinds that passed → data/final.json."""
import json, sys, pathlib, numpy as np, datetime as dt; sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / 'lib'))
from past import *
mode, only = sys.argv[1], sys.argv[2:]; a, b = (day(2024, 1, 1), day(2026, 1, 1)) if mode == 'choose' else (day(2026, 1, 1), day(2026, 7, 13) + 1440); end = N - 60; rng = np.random.default_rng(5)
busy = np.array(sorted(i for k, v in EVENTS.items() for i in v)); quiet = lambda i: np.abs(busy - i).min() > 60
local = lambda i: when(i).astimezone(NY)
def same_clock(i):  # the same New York time on the other days of the same sort, without any report or the FOMC within the hour
    t = local(i); out = []; d0 = local(a).date()
    for q in range((b - a) // 1440 + 1):
        d = d0 + dt.timedelta(days=q); j = int(dt.datetime(d.year, d.month, d.day, t.hour, t.minute, tzinfo=NY).timestamp()) // 60 - T0
        if a <= j < min(b, end) and (d.weekday() > 4) == (t.weekday() > 4) and quiet(j): out.append(j)
    return out
CLOCKS = {'funding': lambda u, n: u.minute == 0 and u.hour in (0, 8, 16), 'expiry, daily': lambda u, n: u.minute == 0 and u.hour == 8, 'expiry, last Friday': lambda u, n: u.minute == 0 and u.hour == 8 and u.weekday() == 4 and (u + dt.timedelta(days=7)).month != u.month, 'New York opens': lambda u, n: (n.hour, n.minute) == (9, 30) and n.weekday() < 5}
kinds = {k: [i for i in v if a <= i < min(b, end)] for k, v in EVENTS.items()}
for k, f in CLOCKS.items(): kinds[k] = [i for i in range(a, min(b, end), 30) if f(when(i), local(i)) and quiet(i)]
if only: kinds = {k: kinds[k] for k in only}
med = lambda q: float(np.median(q)); out = {}; cache = {}; pooled = []
for k, v in kinds.items():
    r = np.array([R(i) for i in v]); base = []
    if k in CLOCKS: B = [np.array([R(j) for j in (i - 60, i + 60) if quiet(j) and a <= j < end]) for i in v]; norm = np.array([x for g in B for x in g])
    else:
        for i in v:
            t = local(i); key = (t.hour, t.minute, t.weekday() > 4)
            if key not in cache: cache[key] = np.array([R(j) for j in same_clock(i)])
        keys = sorted({(local(i).hour, local(i).minute, local(i).weekday() > 4) for i in v}); norm = np.concatenate([cache[q] for q in keys])
    m0 = med(norm); boot = np.sort([med(rng.choice(r, len(r))) / med(rng.choice(norm, len(norm))) for _ in range(2000)]); years = [med([x for x, i in zip(r, v) if when(i).year == y]) / m0 for y in sorted({when(i).year for i in v})]
    far, far0 = (r > FAR).mean(), (norm > FAR).mean(); out[k] = {'events': len(v), 'usual': len(norm), 'median R': round(med(r), 3), 'usual median': round(m0, 3), 'times': round(med(r) / m0, 2), '95%': [round(boot[49], 2), round(boot[1949], 2)], 'by year': [round(y, 2) for y in years], 'beyond far %': [round(100 * far, 1), round(100 * far0, 1)]}
    q = out[k]; ok = q['times'] >= 1.5 and boot[49] > 1.2 and far >= 1.5 * far0 and min(years) > 1.2 if mode == 'choose' else q['times'] > 1.2; q['pass'] = bool(ok); pooled.append((r / m0)); print(f"{k:20s}", 'PASS' if ok else '    ', {x: y for x, y in q.items() if x != 'pass'})
if mode == 'final': p = np.concatenate(pooled); boot = np.sort([med(rng.choice(p, len(p))) for _ in range(2000)]); out['together'] = {'events': len(p), 'times': round(med(p), 2), '95%': [round(boot[49], 2), round(boot[1949], 2)], 'pass': bool(boot[49] > 1.2)}; print('together', out['together'])
(HERE / f'data/{mode}.json').write_text(json.dumps(out, indent=1, default=float))

"""python -I mockups/event-clock/tools/around.py : how wild each five minutes are around the events that passed, on 2024 and 2025, times the usual of the same New York time on days without any → data/around.json. The size is the Expected
Move engine's of 60 minutes before the event, for every five minutes of both. calls: how often price went beyond the engine's `far` within 15 minutes, read at the last M5 close from which those 15 minutes still hold the event."""
import json, sys, pathlib, numpy as np, datetime as dt; sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / 'lib'))
from past import *
a, b = day(2024, 1, 1), day(2026, 1, 1); busy = np.array(sorted(i for v in EVENTS.values() for i in v)); quiet = lambda i: np.abs(busy - i).min() > 180; med = np.median
KINDS = {'cpi': (8, 30), 'jobs': (8, 30), 'ppi': (8, 30), 'fomc': (14, 0), 'New York opens': (9, 30)}; out = {}; allr = {}
def days(h, m):
    d = dt.date(2024, 1, 1)
    while d < dt.date(2026, 1, 1):
        if d.weekday() < 5: yield int(dt.datetime(d.year, d.month, d.day, h, m, tzinfo=NY).timestamp()) // 60 - T0
        d += dt.timedelta(days=1)
def five(i, j): return way(i + 5 * j, 0, 5) / size[(i - 60) // 5]
for k, (h, m) in KINDS.items():
    U = [i for i in days(h, m) if quiet(i)]; V = [i for i in EVENTS[k] if a <= i < b] if k in EVENTS else U
    if k in EVENTS: base = [med([five(i, j) for i in U]) for j in range(-12, 25)]
    else: base = [med([five(i, j) for i in U for i in (i,)]) * 0 + med([five(i + s, j) for i in U for s in (-60, 60)]) for j in range(-12, 25)]
    r = [med([five(i, j) for i in V]) / q for j, q in zip(range(-12, 25), base)]; allr[k] = r
    call = lambda L, j: round(100 * float(np.mean([way(i + 5 * j, 0, 15) / size[(i + 5 * j) // 5] > FAR for i in L])), 1)
    out[k] = {'events': len(V), 'usual': len(U), 'times, five minutes from': {str(5 * j): round(float(x), 2) for j, x in zip(range(-12, 25), r)}, 'calls beyond far %': {str(-5 * q): [call(V, -q), call(U, -q)] for q in (2, 1, 0)}}
    print(k, len(V), len(U)); print('  ', ' '.join(f'{5 * j}:{x:.1f}' for j, x in zip(range(-12, 25), r))); print('   beyond far within 15 min, read 10, 5, 0 min before:', out[k]['calls beyond far %'])
pool = [float(med([allr[k][q] for k in ('cpi', 'jobs', 'ppi', 'fomc')])) for q in range(37)]; out['the four reports'] = {str(5 * j): round(x, 2) for j, x in zip(range(-12, 25), pool)}; print('four', ' '.join(f'{5 * j}:{x:.1f}' for j, x in zip(range(-12, 25), pool)))
(HERE / 'data/around.json').write_text(json.dumps(out, indent=1))

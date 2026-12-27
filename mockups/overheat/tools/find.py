"""Hot minutes of BTC, December 2025 and January 2026, for the pictures (python3 -I tools/find.py), and .data/said.json for tools/parity.mjs."""
import json, os, sys, datetime as dt, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from measure import load, heat, HERE
S = load('BTCUSDT', '2025-12-02', '2026-01-31'); c = S[11::12, 1]; h = heat(c); t0 = int(dt.datetime(2025, 12, 1, tzinfo=dt.timezone.utc).timestamp()); at = lambda i: dt.datetime.fromtimestamp(t0 + 60 * (i + 1), dt.timezone.utc).strftime('%m-%d %H:%M')
json.dump({'c': c.tolist(), 'h': [[int(i), float(h[i])] for i in range(1000, len(c), 7)]}, open(os.path.join(HERE, '.data/said.json'), 'w'))
for lo, hi in ((1, 1.2), (1.4, 1.7), (2, 2.6), (3, 9)):
    for s in (1, -1): i = np.where((h * s >= lo) & (h * s < hi) & (np.arange(len(h)) > 13000) & ((np.arange(len(h)) + 1) % 5 > 0))[0]; q = np.random.default_rng(3).choice(i, min(6, len(i)), replace=False); print(lo, 'up run' if s > 0 else 'down run', *[f'{at(k)} ({h[k]:.2f})' for k in sorted(q)])

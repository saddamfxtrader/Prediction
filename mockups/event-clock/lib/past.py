"""How far price went after a moment, in the Expected Move engine's own size of that moment (src/analyzers/expectedMove.js; its numbers as ../touch/.data/move.json keeps them), on BTCUSDT spot M1 from December 2023 to 13 July 2026."""
import datetime as dt, json, pathlib, numpy as np
from zoneinfo import ZoneInfo
HERE = pathlib.Path(__file__).resolve().parent.parent; UTC, NY = dt.timezone.utc, ZoneInfo('America/New_York'); T0 = int(dt.datetime(2023, 12, 1, tzinfo=UTC).timestamp()) // 60
MOVE = json.load(open(HERE.parent / 'touch/.data/move.json')); S = np.load(HERE.parent / 'fake-breakout/.data/spot.npy'); N = len(S); K = N // 5; H, L, C = S[:, 1], S[:, 2], S[:, 3]; FAR = 1.5179; NEAR = 0.97148
h5, l5 = H.reshape(-1, 5).max(1), L.reshape(-1, 5).min(1); x = np.log(h5 / l5) ** 2 / (4 * np.log(2)); cum = np.concatenate([[0], np.cumsum(x)])
ny = [dt.datetime.fromtimestamp((T0 + 60 * i) * 60, UTC).astimezone(NY) for i in range(K // 12 + 1)]; clocks = np.array([p.hour + (24 if p.weekday() > 4 else 0) for p in ny]); k_ = np.arange(K + 1); size = np.array(MOVE['clock'])[clocks[k_ // 12]].astype(float)
for w, b in zip(MOVE['windows'], MOVE['weights']): v = np.full(K + 1, np.nan); v[w:] = (cum[w:] - cum[:-w]) / w; size += b * np.log(np.sqrt(v) + MOVE['floor'])
size[:288] = np.nan; size = np.exp(size)
"""i: a minute (index), always an M5 opening. way(i, a, b): the farthest price went from the close before i, between a and b minutes after it, a share of the price."""
def way(i, a, b): p = C[i - 1]; return max(H[i + a:i + b].max() / p - 1, 1 - L[i + a:i + b].min() / p)
def R(i, a=0, b=15, at=None): return way(i, a, b) / size[(i if at is None else at) // 5]
index = lambda s: int(dt.datetime.fromisoformat(s.replace('Z', '+00:00')).timestamp()) // 60 - T0
when = lambda i: dt.datetime.fromtimestamp((T0 + i) * 60, UTC)
EVENTS = {k: [index(s) for s in v] for k, v in json.load(open(HERE / 'data/events.json')).items()}
day = lambda y, m, d: int(dt.datetime(y, m, d, tzinfo=UTC).timestamp()) // 60 - T0

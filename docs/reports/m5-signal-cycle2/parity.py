# An Export (.md) against the replay: the rule's inputs and P(Up) of every signal, P(Up) of every
# candle record's moments, the SMC E/I of every signal, every result against Binance's own M5
# candle (fives.pkl), and the signals the hour's policy gives over the records' full hours.
#   python3 parity.py EXPORT.md WORKDIR
import sys, os, re, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, pandas as pd
from lib import *
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..')
md, W = sys.argv[1], sys.argv[2]
blocks = [json.loads(b) for b in re.findall(r"```json\n(.*?)\n```", open(md, encoding='utf-8').read(), re.S)]
S = next(b['signals'] for b in blocks if 'signals' in b); C = next(b['candles'] for b in blocks if 'candles' in b)
cfg = load_config(os.path.join(ROOT, 'src', 'config.js'))
D = pd.read_pickle(os.path.join(W, 'feat.pkl')); D['p'] = prob_up(D, cfg['model'])
key = D.set_index(['target', 'off'])
dp = [abs(key.loc[(s['id'], s['second'])]['p'] - s['modelUp']) for s in S]
df = {k: max(abs(key.loc[(s['id'], s['second'])][k] - s['atSignal']['rule']['features'][k]) for s in S) for k in FEAT}
print('signals', len(S), 'max |P(Up) replay - record|', round(max(dp), 6), 'max |feature diff|', {k: round(v, 3) for k, v in df.items()})
dm = [key.loc[(c['id'], int(k[1:]))]['p'] - v['pUp'] for c in C for k, v in (c.get('moments') or {}).items() if v and (c['id'], int(k[1:])) in key.index]
print('candle moments', len(dm), 'mean |diff|', round(float(np.mean(np.abs(dm))), 6), 'max', round(float(np.max(np.abs(dm))), 6))
F = pd.read_pickle(os.path.join(W, 'fives.pkl'))
bad = 0
for s in S:
    o, c = F.o.get(s['id']), F.c.get(s['id'])
    if o is None: continue
    won = (c > o) if s['direction'] == 'Up' else (c <= o)
    bad += won != s['result']['won']
for r in C:
    o, c = F.o.get(r['id']), F.c.get(r['id'])
    if o is None: continue
    bad += ('Up' if c > o else 'Down' if c < o else 'tie') != r['result']['direction']
print('results against Binance M5 candles: mismatches', bad, 'of', len(S) + len(C))
smc = os.path.join(W, 'smc.csv')
if os.path.exists(smc):
    M = pd.read_csv(smc).set_index('m5'); code = lambda t: 1 if t == 'up' else -1 if t == 'down' else 0
    def rec_smc(s):
        i, e = s['atSignal']['smc']['internal'], s['atSignal']['smc']['external']
        return (code(i['trend']), i['bos'], i['choch'], code(e['trend']), e['bos'], e['choch'])
    mis = sum(tuple(int(x) for x in M.loc[s['id'] - 300000].values) != rec_smc(s) for s in S)
    print('SMC E/I mismatches', mis, 'of', len(S))
hours = json.loads(json.dumps(next(b['summary'] for b in blocks if 'summary' in b)['hours']['perHour']))
if hours:
    t0 = min(pd.Timestamp(h.replace('Z', '+00:00')).value // 10**6 for h in hours); t1 = max(pd.Timestamp(h.replace('Z', '+00:00')).value // 10**6 for h in hours) + 3600000
    R, _ = simulate(D[(D.target >= t0) & (D.target < t1)], cfg['strong'], cfg['table'])
    rec = {s['id']: (s['second'], s['direction']) for s in S if t0 <= s['id'] < t1}
    sim = {int(r.target): (int(r.off), 'Up' if r.up else 'Down') for r in R.itertuples()}
    same = sum(rec.get(k) == v for k, v in sim.items())
    print('full hours: records', len(rec), 'replay', len(sim), 'same candle, second and side', same)
    for k in sorted(set(rec) ^ set(sim)): print('  differs', pd.Timestamp(k, unit='ms'), rec.get(k), sim.get(k))

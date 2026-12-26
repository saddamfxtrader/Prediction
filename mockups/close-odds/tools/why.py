"""python3 -I tools/why.py : why the test failed -> data/why.json. By month: how far price goes in the last 10 seconds of an M5 candle against any other 10 seconds of it, and how often the side still turns there.
python3 -I tools/why.py where : the same numbers of 2025 on parts of 1 January to 13 July 2026 (looked at after the test, so no test themselves) -> data/where.json"""
import sys, os, json, datetime as dt, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import measure as m
def judge(R, w, kind='A++'):
    R = m.usable(R[np.isin(R[:, m.N['left']], m.LEFT)]); y = m.held(R); p = m.shown(m.chance(R, kind, w)); t = m.table(p, y, R[:, m.N['left']]); g = np.digitize(R[:, m.N['size']], np.quantile(R[:, m.N['size']], (1 / 3, 2 / 3))); up = R[:, m.N['now']] > R[:, m.N['open']]; gap = lambda q: round(float(p[q].mean() - 100 * y[q].mean()), 2)
    mo = np.array([dt.datetime.fromtimestamp(x, dt.timezone.utc).month for x in R[:, m.N['T']]]); a = [gap(g == i) for i in range(3)]; b = {int(k): gap(mo == k) for k in np.unique(mo)}; c = [gap(up), gap(~up)]; worst, mean = m.off(t)
    return dict(candles=len(np.unique(R[:, m.N['T']])), worst=worst, mean=mean, calm_usual_wild=a, months=b, up_down=c, all_conditions=bool(worst <= 3 and mean < 1.5 and max(map(abs, a + c + list(b.values()))) <= 2), table=t)
if sys.argv[1:] == ['where']:
    w = np.array(json.load(open(os.path.join(m.HERE, 'data/model.json')))['A++']); at = lambda s: dt.datetime.fromisoformat(s + 'T00:00:00+00:00').timestamp(); T = m.N['T']; X = m.features('2025-12-30', '2026-07-13'); S = m.features('2025-12-30', '2026-07-13', 150); cut = lambda R, a, b: R[(R[:, T] >= at(a)) & (R[:, T] < at(b))]
    out = {'real candles, 1 January to 11 February': judge(cut(X, '2026-01-01', '2026-02-12'), w), 'real candles, 12 February to 13 July': judge(cut(X, '2026-02-12', '2026-07-14'), w), 'five minutes that begin 2:30 later, 1 January to 11 February': judge(cut(S, '2026-01-01', '2026-02-12'), w), 'five minutes that begin 2:30 later, 12 February to 13 July': judge(cut(S, '2026-02-12', '2026-07-14'), w)}
    L = m.usable(cut(X, '2026-02-12', '2026-05-01')); out['real candles, 1 May to 13 July, learnt again on 12 February to 30 April'] = judge(cut(X, '2026-05-01', '2026-07-14'), m.fit(L, 'A++', m.held(L)))
    json.dump(out, open(os.path.join(m.HERE, 'data/where.json'), 'w'), indent=1)
    for k, v in out.items(): print(k, json.dumps({a: b for a, b in v.items() if a != 'table'}), *(f"   {x['left']}: {x['said']} {x['mean']} -> {x['held']} ({x['n']})" for x in sorted((x for x in v['table'] if x['n'] >= 500), key=lambda x: -abs(x['mean'] - x['held']))[:2]), sep='\n')
    sys.exit()
out = {}
for y, mo in [(2025, k) for k in range(1, 13)] + [(2026, k) for k in range(1, 8)]:
    a = dt.date(y, mo, 1); b = min(dt.date(y + mo // 12, mo % 12 + 1, 1) - dt.timedelta(1), dt.date(2026, 7, 13)); _, B = m.load(str(a), str(b)); c = np.log(B[:, 3]); n = len(c) // 60
    r = np.concatenate([[0], np.diff(c)]).reshape(n, 60); C = B.reshape(n, 60, 4); rms = lambda x: 1e4 * float(np.sqrt(np.mean(x ** 2)))
    ten = r.reshape(n, 30, 2).sum(2); med = np.median(np.abs(ten), 0) * 1e4; zero = (ten == 0).mean(0)
    side = np.sign(C[:, 57, 3] - C[:, 0, 0]); end = np.sign(C[:, 59, 3] - C[:, 0, 0]); ok = (side != 0) & (end != 0); s4 = np.sign(C[:, 45, 3] - C[:, 0, 0]); s5 = np.sign(C[:, 47, 3] - C[:, 0, 0]); ok4 = (s4 != 0) & (s5 != 0)
    out[f'{y}-{mo:02d}'] = dict(m5=round(rms(r.sum(1)), 2), mid10=round(rms(ten[:, 5:25]), 3), last10=round(rms(ten[:, 29]), 3), first10=round(rms(ten[:, 0]), 3), median_mid10=round(float(np.median(med[5:25])), 3), median_last10=round(float(med[29]), 3), still_mid=round(100 * float(zero[5:25].mean()), 1), still_last=round(100 * float(zero[29]), 1), holds_last10=round(100 * float((side == end)[ok].mean()), 1), holds_same10_a_minute_before=round(100 * float((s4 == s5)[ok4].mean()), 1))
json.dump(out, open(os.path.join(m.HERE, 'data/why.json'), 'w'), indent=1); K = list(out['2025-01']); print('month   ', *(f'{k[:12]:>13}' for k in K)); [print(k, ' ', *(f'{v[x]:13}' for x in K)) for k, v in out.items()]

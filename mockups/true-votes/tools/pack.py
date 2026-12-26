"""python3 -I tools/pack.py : the files of tools/fetch.sh → .data/packed.json: rows by the M5 candle's number since 1 December 2024. Nothing after 13 July 2026 is read."""
import calendar, glob, io, json, os, time, zipfile
from concurrent.futures import ThreadPoolExecutor
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); D = f'{HERE}/.data'; T0 = calendar.timegm((2024, 12, 1, 0, 0, 0)); END = calendar.timegm((2026, 7, 14, 0, 0, 0)); N = (END - T0) // 300
rows = lambda f: (lambda z: z.read(z.namelist()[0]).decode().split('\n'))(zipfile.ZipFile(f)); at = lambda s: calendar.timegm(time.strptime(s, '%Y-%m-%d %H:%M:%S'))
def klines(c, full=False):
    out = [None] * N
    for f in sorted(glob.glob(f'{D}/zip/{c}USDT-5m-*.zip')):
        for r in rows(f):
            r = r.split(',')
            if len(r) < 11 or not r[0].isdigit(): continue
            t = int(r[0]); t //= 1000000 if t > 1e14 else 1000; i = (t - T0) // 300
            if 0 <= i < N: out[i] = [float(r[k]) for k in (1, 2, 3, 4, 5, 9)] if full else float(r[4])
    return out
COINS = ['ETH', 'BNB', 'SOL', 'XRP', 'DOGE', 'ADA', 'TRX', 'AVAX', 'LINK', 'DOT', 'LTC', 'BCH', 'NEAR', 'UNI', 'APT', 'SUI', 'XLM', 'HBAR', 'ATOM', 'FIL']
P = {'t0': T0 * 1000, 'n': N, 'btc': klines('BTC', True), 'usdc': klines('USDC'), 'coins': {c: klines(c) for c in COINS}}
oi, people, top, book = ([None] * (N + 1) for _ in range(4))  # by the close they belong to
for f in glob.glob(f'{D}/zip/metrics-*.zip'):
    for r in rows(f)[1:]:
        r = r.split(',')
        if len(r) < 8: continue
        i = round((at(r[0]) - T0) / 300); num = lambda s: float(s) if s not in ('', '""') else None
        if 0 <= i <= N: oi[i], top[i], people[i] = num(r[2]), num(r[5]), num(r[6])
for f in glob.glob(f'{D}/zip/depth-*.zip'):
    was = None
    for r in rows(f)[1:]:
        r = r.split(',')
        if len(r) < 4: continue
        p = float(r[1])
        if p == -1: was = (r[0], float(r[2]))
        elif p == 1 and was and was[0] == r[0]:
            t = at(r[0]); i = -(-(t - T0) // 300)  # the next close
            if 0 <= i <= N and T0 + i * 300 - t <= 120: book[i] = 100 * was[1] / (was[1] + float(r[2]))
P.update(oi=oi, people=people, top=top, book=book, coinbase=[None] * N, funding={}, dvol={})
for f in glob.glob(f'{D}/api/cb-*.json'):
    for k in json.load(open(f)):
        i = (k[0] - T0) // 300
        if 0 <= i < N: P['coinbase'][i] = k[4]
for f in glob.glob(f'{D}/api/funding-*.json'):
    for k in json.load(open(f))['result']: P['funding'][round(k['timestamp'] / 3.6e6)] = k['interest_8h']
for f in glob.glob(f'{D}/api/dvol-*.json'):
    for k in json.load(open(f))['result']['data']: P['dvol'][k[0] // 3600000 + 1] = k[4]  # by the hour it closed
json.dump(P, open(f'{D}/packed.json', 'w'))
print({k: sum(x is None for x in v) for k, v in P.items() if isinstance(v, list)}, 'coins', {c: sum(x is None for x in v) for c, v in P['coins'].items() if None in v}, 'funding', len(P['funding']), 'dvol', len(P['dvol']))

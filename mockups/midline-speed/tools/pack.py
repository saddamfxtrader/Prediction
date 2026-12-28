# python3 tools/pack.py : .data/coinvol.json ({ coin: [volume, quote volume] } by M5 candle, from the zips of mockups/true-votes) and .data/options-trades.json ({ M5 candle: [puts, calls, puts bought, calls bought] })
import calendar, glob, json, os, re, zipfile
H = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."); Z = f"{H}/../true-votes/.data/zip"; T0 = calendar.timegm((2024, 12, 1, 0, 0, 0)); N = (calendar.timegm((2026, 7, 14, 0, 0, 0)) - T0) // 300; out = {}
for c in "ETH BNB SOL XRP DOGE ADA TRX AVAX LINK DOT LTC BCH NEAR UNI APT SUI XLM HBAR ATOM FIL".split():
    v, q = [0] * N, [0] * N
    for f in sorted(glob.glob(f"{Z}/{c}USDT-5m-*.zip")):
        z = zipfile.ZipFile(f)
        for r in z.read(z.namelist()[0]).decode().split("\n"):
            r = r.split(",")
            if len(r) < 11 or not r[0].isdigit(): continue
            t = int(r[0]); t //= 1000000 if t > 1e14 else 1000; i = (t - T0) // 300
            if 0 <= i < N: v[i] = float(r[5]); q[i] = float(r[7])
    out[c] = [v, q]
json.dump(out, open(f"{H}/.data/coinvol.json", "w")); name = re.compile(r"^BTC-\d{1,2}[A-Z]{3}\d\d-\d+-([CP])$"); out = {}
for f in sorted(glob.glob(f"{H}/.data/options/*.json")):
    for t, n, side, size in json.load(open(f)):
        m = name.match(n)
        if not m: continue
        o = out.setdefault(t // 300000, [0, 0, 0, 0]); k = 0 if m[1] == "P" else 1; o[k] += size
        if side > 0: o[2 + k] += size
json.dump(out, open(f"{H}/.data/options-trades.json", "w")); print(len(out), "candles with option trades")

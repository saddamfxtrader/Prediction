# python3 tools/options.py <the day's first millisecond> <file> : one day of Deribit's BTC option trades → [[time, name, 1 bought / -1 sold, contracts], …] (tools/fetch.sh)
import json, os, subprocess, sys
a, out = int(sys.argv[1]), sys.argv[2]; end, start, seen, rows, more = a + 86399999, a, set(), [], True
while more:
    u = f"https://history.deribit.com/api/v2/public/get_last_trades_by_currency_and_time?currency=BTC&kind=option&start_timestamp={start}&end_timestamp={end}&count=10000&sorting=asc"
    r = json.loads(subprocess.run(["curl", "-fsS", "-m", "40", "--compressed", "--retry", "3", u], capture_output=True, check=True).stdout)["result"]; new = [t for t in r["trades"] if t["trade_id"] not in seen]
    seen |= {t["trade_id"] for t in new}; rows += [[t["timestamp"], t["instrument_name"], 1 if t["direction"] == "buy" else -1, t["amount"]] for t in new]; more = r["has_more"] and bool(new); start = rows[-1][0] if rows else start
json.dump(rows, open(out + ".part", "w")); os.replace(out + ".part", out)

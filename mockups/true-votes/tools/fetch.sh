#!/bin/bash
# bash tools/fetch.sh : what the votes of 2025 and of 1 January to 13 July 2026 need, public and without a key → .data/ (about 0.5 GB; what is there already is left)
cd "$(dirname "$0")/.."; mkdir -p .data/zip .data/api; V=https://data.binance.vision/data; export V
get() { f=$1; [ -s "$f" ] && exit 0; for n in 1 2 3 4; do curl -fsS -m 60 -o "$f.part" "$2" 2>/dev/null && mv "$f.part" "$f" && exit 0; sleep $((n * 2)); done; rm -f "$f.part"; echo "missing $f"; }; export -f get
{ for m in 2024-12 $(for y in 2025 2026; do for k in 01 02 03 04 05 06 07 08 09 10 11 12; do echo $y-$k; done; done | awk '$1 <= "2026-07"'); do for s in BTC ETH USDC BNB SOL XRP DOGE ADA TRX AVAX LINK DOT LTC BCH NEAR UNI APT SUI XLM HBAR ATOM FIL; do echo ".data/zip/${s}USDT-5m-$m.zip $V/spot/monthly/klines/${s}USDT/5m/${s}USDT-5m-$m.zip"; done; done
  for i in $(seq 0 558); do d=$(date -u -d "2025-01-01 +$i days" +%F); echo ".data/zip/metrics-$d.zip $V/futures/um/daily/metrics/BTCUSDT/BTCUSDT-metrics-$d.zip"; echo ".data/zip/depth-$d.zip $V/futures/um/daily/bookDepth/BTCUSDT/BTCUSDT-bookDepth-$d.zip"; done; } | xargs -P 12 -L1 bash -c 'get "$0" "$1"' &
D=https://www.deribit.com/api/v2/public
for i in $(seq 0 19); do a=$(date -u -d "2024-12-25 +$((i * 30)) days" +%s000); b=$(date -u -d "2024-12-25 +$((i * 30 + 30)) days" +%s000); echo ".data/api/funding-$i.json $D/get_funding_rate_history?instrument_name=BTC-PERPETUAL&start_timestamp=$a&end_timestamp=$b"; echo ".data/api/dvol-$i.json $D/get_volatility_index_data?currency=BTC&start_timestamp=$a&end_timestamp=$b&resolution=3600"; done | xargs -P 2 -L1 bash -c 'get "$0" "$1"' &
for i in $(seq 0 559); do a=$(date -u -d "2024-12-31 +$i days" +%F); echo ".data/api/cb-$a.json https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=300&start=${a}T00:00:00Z&end=${a}T23:59:59Z"; done | xargs -P 4 -L1 bash -c 'get "$0" "$1"' &
wait; echo "zips $(ls .data/zip | wc -l), answers $(ls .data/api | wc -l)"

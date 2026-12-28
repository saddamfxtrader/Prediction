#!/bin/bash
# bash tools/fetch.sh : Binance's monthly M1 candles of BTCUSDT, December 2024 to July 2026, public and without a key → .data/raw, then .data/btc-m1.f64 (tools/to-bin.py). M5's data are mockups/true-votes/.data (its own fetch.sh and pack.py).
cd "$(dirname "$0")/.."; mkdir -p .data/raw; V=https://data.binance.vision/data/spot/monthly/klines/BTCUSDT/1m; export V
get() { f=.data/raw/BTCUSDT-1m-$1.zip; [ -s "$f" ] && exit 0; for n in 1 2 3; do curl -fsS -m 60 -o "$f.part" "$V/BTCUSDT-1m-$1.zip" && mv "$f.part" "$f" && exit 0; sleep $n; done; echo "missing $1"; }; export -f get
{ echo 2024-12; for y in 2025 2026; do for k in 01 02 03 04 05 06 07 08 09 10 11 12; do echo $y-$k; done; done; } | awk '$1 <= "2026-07"' | xargs -P 6 -I{} bash -c 'get {}'
python3 -I tools/to-bin.py
[ -s .data/dvol.json ] || node tools/dvol.mjs
[ -d .data/fonts/node_modules ] || npm install --silent --prefix .data/fonts @fontsource/noto-sans-bengali @fontsource/inter

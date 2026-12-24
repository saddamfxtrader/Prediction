#!/bin/sh
# The 1-second candles the running candle is made of (BTCUSDT spot, 2026-12-04 … 19, about 90 MB as .f64), from data.binance.vision, each against its checksum. Not in git.
#   sh tools/fetch.sh <folder>      then: export ROWS_DATA=<folder>
set -eu
here=$(cd "$(dirname "$0")" && pwd); mkdir -p "$1"; out=$(cd "$1" && pwd); raw=$(mktemp -d); trap 'rm -rf "$raw"' EXIT
for d in 04 05 06 07 08 09 10 11 12 13 14 15 16 17 18 19; do
  f="BTCUSDT-1s-2026-12-$d.zip"; url="https://data.binance.vision/data/spot/daily/klines/BTCUSDT/1s/$f"
  curl -fsS --retry 4 -o "$raw/$f" "$url"; curl -fsS --retry 4 -o "$raw/$f.CHECKSUM" "$url.CHECKSUM"
  (cd "$raw" && sha256sum -c "$f.CHECKSUM"); python3 -I "$here/sec.py" "$raw/$f" "$out/2026-12-$d.f64"; rm "$raw/$f"
done

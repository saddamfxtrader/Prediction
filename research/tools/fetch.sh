#!/bin/sh
# BTCUSDT Spot M1 candles from Binance's public archive (no API key), each file against its checksum, then one binary file.
#   sh research/tools/fetch.sh <folder>      then: export SMC_DATA=<folder>
# Months 2024-12 … 2026-11 (24 whole months). Not in git (about 50 MB zipped, 67 MB as m1.f64).
set -eu
here=$(cd "$(dirname "$0")" && pwd); mkdir -p "$1/raw"; out=$(cd "$1" && pwd)
base=https://data.binance.vision/data/spot/monthly/klines/BTCUSDT/1m
python3 -I -c "
y,m=2024,12
for i in range(24):
    print(f'BTCUSDT-1m-{y}-{m:02d}.zip'); m+=1
    if m>12: y+=1; m=1" > "$out/files.txt"
cd "$out/raw"
xargs -P 6 -I{} sh -c "test -s {} || { curl -fsS --retry 4 -o {} $base/{} && curl -fsS --retry 4 -o {}.CHECKSUM $base/{}.CHECKSUM; }" < "$out/files.txt"
while read -r f; do printf '%s\n' "$(cat "$f.CHECKSUM")" | sha256sum -c --quiet || { echo "BAD CHECKSUM $f"; exit 1; }; done < "$out/files.txt"
echo "checksums: all $(wc -l < "$out/files.txt") files match"
python3 -I "$here/to-bin.py" "$out/raw" "$out/m1.f64"

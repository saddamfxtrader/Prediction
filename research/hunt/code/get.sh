B=https://data.binance.vision/data; cd "$(dirname "$0")/z"
one() { f=$(basename $1); [ -s $2$f ] || { curl -sf --retry 4 --max-time 300 -o $2$f.part $B/$1 && mv $2$f.part $2$f || echo "missing $1"; }; }; export -f one; export B
M25=$(for y in 2025 2026; do for m in 01 02 03 04 05 06 07 08 09 10 11 12; do [ $y$m -le 202606 ] && echo $y-$m; done; done); MALL=$(for y in 2021 2022 2023 2024 2025 2026; do for m in 01 02 03 04 05 06 07 08 09 10 11 12; do [ $y$m -le 202606 ] && echo $y-$m; done; done)
{ for m in $MALL; do echo futures/um/monthly/klines/BTCUSDT/1m/BTCUSDT-1m-$m.zip fut-; echo futures/um/monthly/premiumIndexKlines/BTCUSDT/1m/BTCUSDT-1m-$m.zip prem-; done
for m in $M25; do for s in SOLUSDT BNBUSDT XRPUSDT; do echo spot/monthly/klines/$s/1m/$s-1m-$m.zip spot-; done; done
for m in $M25; do echo spot/monthly/klines/BTCUSDT/1s/BTCUSDT-1s-$m.zip s-; done; for m in $M25; do echo spot/monthly/klines/ETHUSDT/1s/ETHUSDT-1s-$m.zip s-; done
d=2025-01-01; while [ "$d" != 2026-07-01 ]; do echo futures/um/daily/metrics/BTCUSDT/BTCUSDT-metrics-$d.zip met-; echo futures/um/daily/bookDepth/BTCUSDT/BTCUSDT-bookDepth-$d.zip book-; d=$(date -I -d "$d + 1 day"); done; } | xargs -P 10 -L 1 bash -c 'one $0 $1'
echo done

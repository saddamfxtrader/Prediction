B=https://data.binance.vision/data; cd "$(dirname "$0")/z"
one() { f=$(basename $1); [ -s $2$f ] || { curl -sf --retry 4 --max-time 300 -o $2$f.part $B/$1 && mv $2$f.part $2$f || echo "missing $1"; }; }; export -f one; export B
{ for y in 2024 2023; do for m in 01 02 03 04 05 06 07 08 09 10 11 12; do for s in BTCUSDT ETHUSDT; do echo spot/monthly/klines/$s/1s/$s-1s-$y-$m.zip s-; done; done; done; d=2023-01-01; while [ "$d" != 2025-01-01 ]; do echo futures/um/daily/metrics/BTCUSDT/BTCUSDT-metrics-$d.zip met-; echo futures/um/daily/bookDepth/BTCUSDT/BTCUSDT-bookDepth-$d.zip book-; d=$(date -I -d "$d + 1 day"); done; } | xargs -P 12 -L 1 bash -c 'one $0 $1'
echo done

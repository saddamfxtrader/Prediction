B=https://data.binance.vision/data; cd "$(dirname "$0")/z"
one() { f=$(basename $1); [ -s $2$f ] || { curl -sf --retry 4 --max-time 300 -o $2$f.part $B/$1 && mv $2$f.part $2$f || echo "missing $1"; }; }; export -f one; export B
for i in 01 02 03 04 05 06 07 08 09 10 11 12 13; do d=2026-07-$i; for s in BTCUSDT ETHUSDT; do echo spot/daily/klines/$s/1s/$s-1s-$d.zip day-; done; echo futures/um/daily/klines/BTCUSDT/1m/BTCUSDT-1m-$d.zip fut-; echo futures/um/daily/premiumIndexKlines/BTCUSDT/1m/BTCUSDT-1m-$d.zip prem-; echo futures/um/daily/metrics/BTCUSDT/BTCUSDT-metrics-$d.zip met-; echo futures/um/daily/bookDepth/BTCUSDT/BTCUSDT-bookDepth-$d.zip book-; done | xargs -P 8 -L 1 bash -c 'one $0 $1'
echo done

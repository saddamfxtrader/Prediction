#!/bin/bash
# bash tools/days.sh FIRST LAST : each day's trades from Binance's own archive, read once through tools/orders.c and not kept → .data/days/DAY.csv, DAY.whales.csv. A day that is there is left.
cd "$(dirname "$0")/.."; mkdir -p .data/days; [ .data/orders -nt tools/orders.c ] || gcc -O2 -o .data/orders tools/orders.c || exit 1
one() { d=$1; o=.data/days/$d; [ -s $o.csv ] && exit 0; z=$(mktemp); for n in 1 2 3; do curl -fsS -m 100 -o "$z" "https://data.binance.vision/data/spot/daily/aggTrades/BTCUSDT/BTCUSDT-aggTrades-$d.zip" 2>/dev/null && unzip -p "$z" 2>/dev/null | .data/orders $o.part $o.whales.csv 2>$o.log && mv $o.part $o.csv && break; sleep $((2 * n)); done; rm -f "$z"; [ -s $o.csv ] || echo "missing $d"; }; export -f one
d=$1; while [[ ! $d > $2 ]]; do echo $d; d=$(date -u -d "$d +1 day" +%F); done | xargs -P 6 -I{} bash -c 'one {}'

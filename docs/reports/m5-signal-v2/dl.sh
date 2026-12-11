#!/bin/bash
# download BTCUSDT 1s daily zips from data.binance.vision for a date range
# usage: dl.sh FROM TO [DIR]  (e.g. dl.sh 2026-05-01 2026-12-10 zips)
mkdir -p "${3:-zips}" && cd "${3:-zips}" || exit 1
d="$1"; end="$2"
days=()
while [[ "$d" < "$end" || "$d" == "$end" ]]; do days+=("$d"); d=$(date -u -d "$d + 1 day" +%F); done
printf '%s\n' "${days[@]}" | xargs -P 6 -I{} sh -c 'f=BTCUSDT-1s-{}.zip; [ -s "$f" ] || for i in 1 2 3; do curl -sS -f -O "https://data.binance.vision/data/spot/daily/klines/BTCUSDT/1s/$f" && break; sleep 2; done'
echo done; ls | wc -l

#!/bin/bash
# bash tools/days.sh <2025|2026> : OKX's own published order books (5000 levels, BTC-USDT Spot; about 100 MB a day, read as it comes, not kept) → .data/day/<date>.bin by tools/book.c Three days at a time; days already there are left.
cd "$(dirname "$0")/.."; mkdir -p .data/day; [ -x .data/book ] || cc -O2 -o .data/book tools/book.c
one() { d=$1; f=.data/day/$d.bin; [ -s "$f" ] && exit 0; for n in 1 2 3; do curl -fsS -m 170 "https://static.okx.com/cdn/okx/match/orderbook/L2/5000lv/daily/${d//-/}/BTC-USDT-L2orderbook-5000lv-$d.tar.gz" | tar xzO | .data/book > "$f.part.$$" && [ "${PIPESTATUS[0]}" = 0 ] && [ "$(stat -c %s "$f.part.$$")" = 10471680 ] && mv "$f.part.$$" "$f" && exit 0; sleep 5; done; rm -f "$f.part.$$"; echo "missing $d"; }
export -f one
if [ "$1" = 2026 ]; then for i in $(seq 0 2 193); do date -u -d "2026-01-01 +$i days" +%F; done; else for i in $(seq 0 60); do date -u -d "2025-11-01 +$i days" +%F; done; fi | xargs -P 3 -I{} bash -c 'one {}'
echo "$1 done: $(ls .data/day/$1-*.bin | wc -l) days"

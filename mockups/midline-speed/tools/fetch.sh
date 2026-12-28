#!/bin/bash
# bash mockups/midline-speed/tools/fetch.sh : what tools/measure.mjs reads → .data/ (public, without a key; about 0.5 GB with mockups/true-votes/.data, whose own fetch.sh and pack.py are run first; what is there already is left)
set -e; cd "$(dirname "$0")/.."; mkdir -p .data/before .data/options; T=../true-votes
[ -s $T/.data/packed.json ] || { bash $T/tools/fetch.sh; python3 $T/tools/pack.py; }
[ -d .data/before/src ] || git -C "$(git rev-parse --show-toplevel)" archive bddd929 src | tar -x -C .data/before   # the app as it was before
# Deribit's option trades of 90 days: September to 15 October 2025, and 30 May to 13 July 2026
day() { f=.data/options/$1.json; [ -s "$f" ] && exit 0; a=$(date -u -d "$1" +%s)000; for n in 1 2 3; do python3 -I tools/options.py "$a" "$f" && exit 0; sleep $n; done; echo "missing $1"; }; export -f day
{ for i in $(seq 0 44); do date -u -d "2025-09-01 +$i days" +%F; date -u -d "2026-05-30 +$i days" +%F; done; } | xargs -P 5 -I{} bash -c 'day {}'
python3 -I tools/pack.py

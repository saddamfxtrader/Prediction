#!/bin/bash
# one layer on every timeframe at once, the choice on Train, and the chosen lines kept: run.sh 2
cd "$(dirname "$0")"
go() { if [ -f "layer$1.mjs" ]; then node "layer$1.mjs" "${@:2}"; else node layers.mjs "$@"; fi; }
all() { (go "$1" M5; go "$1" M15) & for d in micro middle main; do go "$1" M1 $d & done; wait; }
all "$1" && node choose.mjs "$1" > "../.data/research/table-$1.txt" && LINES=1 all "$1"

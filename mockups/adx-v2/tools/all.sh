#!/bin/bash
# step 2 from the start (about five minutes): candles and the present engine's numbers have to be there (fetch.mjs, engine.mjs)
cd "$(dirname "$0")"; export OPENBLAS_NUM_THREADS=1
three() { for t in M1 M5 M15; do node "$1" $t "${@:2}" & done; wait; }
for l in 1 2; do ./run.sh $l; done
three layer7.mjs "" columns
printf '%s\n' "M1 micro" "M1 middle" "M1 main" "M5 micro" "M5 middle" "M5 main" "M15 micro" "M15 middle" "M15 main" | xargs -P4 -L1 python3 ceiling.py
for l in 3 4 5 6 7 A; do ./run.sh $l; done
three info.mjs
node judge.mjs 1 1 "present engine" & node judge.mjs 2 1 ema & node judge.mjs 3 2 "two limits" & node judge.mjs 4 2 "two limits" & wait
node judge.mjs 5 2 "two limits" & node judge.mjs 6 2 "two limits" & node judge.mjs 7 2 "two limits" & node judge.mjs A 2 "two limits" & wait
three chosen.mjs; three warn.mjs; node strong.mjs & node tried.mjs & node early.mjs & wait

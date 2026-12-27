#!/bin/sh
# Nine more real moments, for the states the tile did not have before (weak, even, late in the candle, just closed) → .data/moments.json. sh mockups/pattern-score-always/tools/moments.sh
cd "$(dirname "$0")/.." && mkdir -p .data && OUT="$PWD/.data/moments.json" AT='{"wup":"2026-01-20T12:05:20","wdn":"2026-01-21T09:10:30","even":"2026-01-21T00:00:40","whot":"2026-01-20T14:50:20","wlate":"2026-01-26T16:38:40","olate":"2026-01-27T09:08:30","slate":"2026-01-25T18:38:50","opp":"2026-01-20T02:04:20","wait":"2026-01-29T17:00:03"}' node ../pattern-score/tools/moments.mjs

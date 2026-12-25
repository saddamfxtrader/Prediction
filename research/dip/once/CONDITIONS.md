# The DIP rule on 2026-07-14 → 2026-12-01, once. Written before any result of these days was seen.
Command: node research/dip/run.mjs 2026-07-14 2026-12-01   (one run; whatever comes is told; no rule and no file of the repository is changed)
Judged by the owner's conditions, not by the script's own HOLDS / BROKEN, on the entry one minute late, unrounded:
  DIP          PASS: the whole 95 % interval is over 50 %.    FAIL: 50 % or less.     Anything else: NOT CLEAR.
  DON'T CHASE  a warning not to enter, so mirrored:  PASS: the whole interval is under 50 %.   FAIL: 50 % or more.   Anything else: NOT CLEAR.
The percent, its limits (a day's bets as one lump) and the losses in a row are the script's. A price that ends where it began: dollar back, in no percent.
Added by parts.mjs from the same rule files on the same days: 1 dollar on every bet (won +1, lost −1), and each month (UTC) apart.
Its totals have to equal the script's; if they do not, that is told and its parts are not used.
No bet of December. The script itself loads the first ten minutes of 1 December, to end a bet entered at 23:56 on 30 November.

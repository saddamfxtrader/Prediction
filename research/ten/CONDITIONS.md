# The ten snap-back engines on 2026-07-14 → 2026-12-28, once. Written before any price of these days was opened for them.

Rules: `src/analyzers/ten.js` as it is in this commit (hashes in `written.sha256`). Every bar was set on 2025 (BOOK's on 15 January – 31 March 2026, the first weeks its data exists) and looked at on 1 January – 13 July 2026.
The days after 13 July 2026 were used for other engines of this app (DIP: `research/dip/README.md`), never for these ten.

    node research/ten/data.mjs    <folder> last 2026-07-03 2026-12-28        (3 – 13 July: only the candles the first readings look back on)
    node research/ten/measure.mjs <folder> last 2026-07-03T00:00:00Z
    TEN_T0=2026-07-03T00:00:00Z node research/ten/judge.mjs <folder> last 2026-07-14T00:00:00Z 2026-12-28T00:00:00Z 5 0     ← the verdict
    … the same with 5 3 (entered a minute after the close) and 15 0 (fifteen minutes): told, not judged

**An engine** (each of the ten), five minutes, entered 5 seconds after the close:

- PASS: the whole 95 % interval is over 50 %.
- FAIL: 50 % or less. Its cell stays, but it does not count in the big number, and the owner is told.
- NOT CLEAR: anything else. It counts, and it is told that it is not proven.

**The big number** (how many more say one side than the other), four or more:

- PASS: the whole 95 % interval is over 50 %. Then it is lit (filled) from four on, as in the owner's design R.
- Otherwise: it is never lit, only written.

One run. No bar, window or rule is changed after it, whatever comes; what comes is told in full.

What was seen before, for comparison (five minutes, 5 seconds after the close):

| | 2025 | 2026, 1 January – 12 July |
|---|---|---|
| TRAP | 54.7 | 56.0 |
| M15 | 57.7 | 60.5 |
| EXIT | 55.7 | 57.8 |
| LADR | 55.7 | 56.7 |
| BOOK | no data | 56.5 |
| FUSE | 52.9 | 55.9 |
| GRND | 53.2 | 54.8 |
| FAIR | 51.9 | 53.9 |
| AREA | 53.0 | 53.8 |
| HIDE | 51.6 | 53.2 |
| four or more | 54.8 | 57.0 |

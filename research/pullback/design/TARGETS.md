# Written before any number of the new design was seen (2026-12-25)

Wanted: the market score for one who trades only with the main trend. A small move against it is a pullback, not the other side's strength.
Only src/ is read, nothing in it is changed. No price after a minute is read to judge a rule, but for the turns of H1 (target 4). No bet is counted.

Days: 40 random whole days of 2025-10-01 → 2026-06-30, every M5 close. The first 20 to design with (D), the last 20 looked at once the rule is fixed (C).

1. No main trend: the numbers are today's, all of them.
2. In a DIP (src/analyzers/dip.js) the score leans against the main trend by 5 or more in at most 10 % of them (today about 63 %).
3. In DON'T CHASE the trend's own number is 60 or more not oftener than in the other minutes with a main trend (today about twice as often).
4. The price of it: when H1's two averages really change over, the new score has the new side ahead at most 15 minutes (middle) later than today's.
5. The leading side changes over per hour not oftener than today.
6. The same market upside down: the same numbers with the sides changed over. 100 in all. Closed candles only, nothing remembered.
7. What is forgiven is never hidden: the picture must show that a pullback runs and how big it is.
If a target is missed it is said so.

## The rule, fixed on the design days (before the check days were opened)
NEW: with a main trend (as DIP has it), what the trends, breaks, ranges and trendlines of M1 and M5, M1's and M5's part of the Structure Score, and M5's chart
patterns say against it is a pullback: it goes to Neutral. M15, H1, Key Level, FLOW, RSI, DIP and the 5 minute call count as ever, against it too.
In DON'T CHASE all the other families' words on its side count 0.8 as well (TREND and MOMENTUM: 0.6 as today). No main trend: nothing changes.
Why with the patterns: without them target 2 is just missed (10.7 %); the price is a longer tail at the turns (90 %: 40 instead of 15 minutes).
Why 0.8: the first value tried (0.8, 0.6) that meets target 3.

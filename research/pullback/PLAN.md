# Entering when M5 turns back to the trend after a pullback: written before any price result was seen (2026-12-25)

Question (the owner's): with the main trend clear, a Pullback shown, and M5 turning back to the trend: what would have come of entering, after 15, 30 and
60 minutes; against entering with the trend without a pullback.

Data this rule has never seen. Its design looked at 40 days of 2025-10-01 → 2026-06-30 (BTC) and at no price result.
  1 BTCUSDT spot: 240 days drawn at random from 2023-01-15 → 2025-09-30. The answer.
  2 ETHUSDT spot: 100 days drawn at random from 2025-01-15 → 2026-06-30. A second market, to see whether it holds.
Not touched: BTC 2026-07-14 → 2026-12-01 (used up once), December 2026 → 2027-01-22 (the paper test).

Read at every M5 close T, closed candles only, the trial engine as fixed in TARGETS.md (NEW):
  G   the main trend (+1, −1, 0 none)       P   the Pullback mark is shown (5 or more of the score forgiven)       m   M5's Micro side
A  "the pullback, then back": G ≠ 0; P was shown at one or more of the 12 closes before (one hour), and G was the same at every close from the last of
   these to T; m is G's side at T and was not at the close before. (Micro is M5's fastest trend line: the first small triangle of the M5 chip.)
B  "the trend alone": G ≠ 0, and P was shown at none of the last 12 closes nor at T.
One trade at a time in each: after an entry the next one is 60 minutes later at the earliest.
Entry: the first price of the minute that begins at T. Exit: the first price of the minute 15, 30, 60 minutes later. In the trend's direction.
Result in % of the price. Won: more than 0 after the spread; lost: less.
Spread: not known for the owner's broker. Counted: 0.01 % for a whole trade (6 dollars at 60,000). Also given: without any, 0.03 %, and the spread at
   which nothing would be left.
Limits: 95 %, by drawing whole days again 2,000 times; for A, for B and for A − B.
Looked at beside it, not the answer: A2, the turn told by one candle (P shown at the close before, and this close beyond the last candle's high, in a trend
   down its low); 5 minutes, the owner's own bet; the two directions; 2023, 2024, 2025 apart. Nothing is changed after the result.

## Changed by the owner on 2026-12-25 before any price result was seen (the reading of the engine was still running; back.mjs was never run)
Only the 5 minute Up/Down bet: 1 dollar, won: 2 dollars back, so 50 % is even. No 15, 30, 60 minutes and no spread. No day from 2026-07-14 on.
Always the main trend's side. Two entries: at the candle's open (T), and one minute later (T + 1 min); each bet runs 5 minutes from its entry.
Counted as research/paper counts it (moved and won of research/paper/rule.mjs): the first price of the bet's first minute against the last of its fifth.
The same price: the dollar is given back, the bet is not in the percent.
One bet for each M5 close in the state:
  ক  the Pullback mark is shown and DIP is there              খ  the Pullback mark is shown and DIP is not
  গ  the entries of A above (the 60 minutes between two entries no longer apply)
  ঘ  the main trend is clear, the Pullback mark is not shown (and DON'T CHASE is not on: that is ঙ)       ঙ  DON'T CHASE is on
  beside them: every close with a main trend; ঘ with DON'T CHASE's closes in it.
ক, খ, ঘ, ঙ do not overlap (a close with both the mark and DON'T CHASE would be in খ and ঙ: counted and told). গ's closes are in খ or ঘ too.
Limits: 95 %, a day's bets as one lump. Days: the same 240 BTC days; the same 100 ETH days beside them.
Known beforehand: DIP and DON'T CHASE were found on 2021 – 2023 and chosen on 2024 (research/dip), so for ক and ঙ only the days from 2024-12-31 on are new:
given apart. The pullback mark, খ, গ and ঘ have never been held against a price.
No rule is changed after the result.

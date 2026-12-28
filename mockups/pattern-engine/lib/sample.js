/*
 * What the card would say at the five states: sample values, written by hand near what the app's own detectors saw on each timeframe's candles at that moment (tools/past.mjs). No engine behind them yet. The scores follow the plan's sum (README.md): pattern 40 + context 25 + timeframes 35, at most 49 in a conflict.
 * bull 34 + 22 + 22 = 78; bear 32 + 17 + 22 = 71; clash 28 + 14 + 4 = 46.
 * tf cells: [code, dir (+1 / -1 / 0), state (form | ready | done | fail | none), strength 0 … 1]. none: no pattern, the code says what the market does. A code's short form: CODES.
 */
export const TFS = Object.freeze(['H4', 'H1', 'M30', 'M15', 'M5', 'M1']);
/** How much each timeframe weighs when the sides are compared (README.md). */
export const WEIGHT = Object.freeze({ H4: 8, H1: 12, M30: 12, M15: 18, M5: 38, M1: 12 });
const row = (...x) => Object.fromEntries(TFS.map((tf, i) => [tf, { tf, code: x[i][0], dir: x[i][1], st: x[i][2], q: x[i][3] }]));
export const SAMPLES = Object.freeze({
  bull: { kind: 'side', dir: 1, score: 78, agree: 5, against: 0, word: 'BULLISH', sub: '5/6 AGREE', cells: row(['FLAG', 1, 'done', 0.7], ['INS', 0, 'ready', 0.4], ['UP', 1, 'none', 0.25], ['FLAG', 1, 'done', 0.65], ['DBL', 1, 'done', 0.85], ['BRK', 1, 'form', 0.45]),
    focus: { tf: 'M5', name: 'DOUBLE BOTTOM', dir: 1, st: 'done', say: 'CONFIRMED', trig: 49981, out: 49836, now: 49994 } },
  bear: { kind: 'side', dir: -1, score: 71, agree: 5, against: 0, word: 'BEARISH', sub: '5/6 AGREE', cells: row(['ENG', -1, 'done', 0.45], ['DN', -1, 'none', 0.25], ['FLAG', -1, 'form', 0.5], ['FLAG', -1, 'ready', 0.7], ['FLAG', -1, 'done', 0.8], ['DBL', 0, 'fail', 0.2]),
    focus: { tf: 'M5', name: 'BEAR FLAG', dir: -1, st: 'done', say: 'CONFIRMED', trig: 48994, out: 49141, now: 48987 } },
  clash: { kind: 'clash', dir: 0, score: 46, agree: 3, against: 3, word: 'CONFLICT', sub: 'M5▲  M30▼', up: 'M5 M15 M1', down: 'M30 H1 H4', cells: row(['BRK', -1, 'done', 0.55], ['DN', -1, 'none', 0.35], ['FLAG', -1, 'done', 0.75], ['DBL', 1, 'done', 0.65], ['DBL', 1, 'done', 0.7], ['FLAG', 1, 'ready', 0.5]),
    focus: { tf: 'M5', name: 'DOUBLE BOTTOM', dir: 1, st: 'done', say: 'M30 AGAINST', trig: 43148, out: 42507, now: 43559, clear: 43980 } },
  calm: { kind: 'calm', dir: 0, score: null, agree: 0, against: 0, word: 'NO PATTERN', sub: 'M5 SIDEWAYS', cells: row(['FLAG', 0, 'fail', 0.2], ['FLAT', 0, 'none', 0.1], ['UP', 1, 'none', 0.3], ['UP', 1, 'none', 0.2], ['FLAT', 0, 'none', 0.1], ['FLAT', 0, 'none', 0.1]),
    focus: { tf: 'M5', name: 'SIDEWAYS', dir: 0, st: 'none', say: 'WAIT FOR A BREAK', hi: 48689, lo: 48310, now: 48567 } },
  wait: { kind: 'wait', dir: 0, score: null, agree: 0, against: 0, word: 'LOADING', sub: 'M30 H1 H4', cells: row(['', 0, 'wait', 0], ['', 0, 'wait', 0], ['', 0, 'wait', 0], ['UP', 1, 'none', 0.25], ['FLAT', 0, 'none', 0.1], ['UP', 1, 'none', 0.2]), focus: { tf: 'M5', name: 'WAITS FOR CANDLES', dir: 0, st: 'wait', say: '' } },
});
SAMPLES.bull && Object.values(SAMPLES).forEach((s) => Object.freeze(s));
/** The same, as it stands when the data is not live: the last known answer and how old it is. */
export const old = (s, minutes = 3) => ({ ...s, old: minutes });

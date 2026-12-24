/*
 * Every change the plan makes to the app, as [file, the text before, the text then]. lib/build.mjs makes a changed copy of the app before it in a temporary
 * folder, and the pictures and the checks run on that copy. Phase 2 put ENGINE and the look B in src/ (the same behaviour, its lines tidied up): tools/check-app.mjs.
 *   ENGINE  the RSI engine's three rules and the calm amber     LOOK.A / B / C  how the RSI line shows it, one of them
 */
export const ENGINE = [
  // 1. POWER in three steps: 4 – 7 points with the three gates is a SETUP (it uses up nothing: the entry's rule stays as it is)
  ['analyzers/rsi.js', 'least: 8, most: 18,', 'setup: 4, least: 8, most: 18,'],
  ['analyzers/rsi.js', 'export const ENTRY_STAYS = 3, CANCEL_STAYS = 2;', 'export const ENTRY_STAYS = 3, CANCEL_STAYS = 2, SETUP_STAYS = 3;'],
  ['analyzers/rsi.js', "    Object.assign(ctx, { used: true, ran: depth });\n    row.state = 'entry';\n  } else if", `    Object.assign(ctx, { used: true, ran: depth, setup: -1 });
    row.state = 'entry';
  } else if (!ctx.used && dip && candle && agreed === d && row.score >= SCORE.setup) {
    ctx.setup = i;
    row.state = 'setup';
  } else if`],
  // … it stays for three closes while the side agrees and the dip makes no new low (a new best price starts anew by itself)
  ['analyzers/rsi.js', '  if (dip) ctx.open = !ctx.used;\n', "  if (ctx.setup < i && (i - ctx.setup > SETUP_STAYS || agreed !== d || ctx.low < was.low)) ctx.setup = -1;\n  if (row.state === 'pullback' && ctx.setup >= 0) row.held = i - ctx.setup;\n  if (dip) ctx.open = !ctx.used;\n"],
  ['analyzers/rsi.js', "  const now = rows[i];\n", "  const now = rows[i];\n  if (now?.state === 'pullback' && now.held && rows[i - now.held]) return { ...rows[i - now.held], t: now.t, side: now.side, E: now.E, ago: now.held };\n"],
  ['analyzers/rsi.js', "new Set(['entry', 'cancelled', 'weak'])", "new Set(['entry', 'setup', 'cancelled', 'weak'])"],
  ['analyzers/rsi.js', 'strong: s.score == null ? null : s.score >= SCORE.least,', 'power: s.score == null ? null : s.score >= SCORE.least ? 2 : s.score >= SCORE.setup ? 1 : 0, candle: s.candle === true,'],
  // 2. CANDLE by itself: whether this very candle closed well, whatever the others say
  ['analyzers/rsi.js', '  if (!ctx.used && dip && candle && agreed === d && row.score >= SCORE.least) {', '  row.candle = dip && candle;\n  if (!ctx.used && dip && candle && agreed === d && row.score >= SCORE.least) {'],
  // 3. The dip's yardstick: the ATR at the best price X, or the ATR now when that is larger; a shrinking ATR alone never makes a dip deeper
  ['analyzers/rsi.js', 'low: Infinity, min7: 100, used: false, open: false, ran });', 'A, low: Infinity, min7: 100, used: false, open: false, ran, setup: -1 });'],
  ['analyzers/rsi.js', 'row.depth = (was.X - Math.min(was.low, buy ? b.l : -b.h)) / A;', 'row.depth = (was.X - Math.min(was.low, buy ? b.l : -b.h)) / Math.max(A, was.A);'],
  // the FLOW line speaks of a SETUP as of the dip it is in: it stays as it is
  ['analyzers/volume.js', "  if (S.state === 'pullback') return say(", "  if (S.state === 'pullback' || S.state === 'setup') return say("],
  // 4. Amber has one meaning: Main is at risk. Kept once per candle beside Main's state
  ['analyzers/trendLife.js', '/** The strength 0 – 99 of a number', `/** Main at risk from |v| RISK down while it weakens, until it is back over RISK_BACK (so that it does not flicker about one number). */
export const RISK = 0.6, RISK_BACK = 0.9;
/** Whether Main is at risk at this candle: it is ending, Middle is against it, or it has weakened to an ordinary noise. was: Main's state before it. */
export function atRisk({ middle, main }, was) {
  if (!main.side) return false;
  if (main.phase === 'ending' || middle.side === -main.side) return true;
  return main.phase === 'weakening' && Math.abs(main.v) < (was?.risk && was.side === main.side ? RISK_BACK : RISK);
}
/** Whether depth d of a row is drawn amber: Main while it is at risk; Middle only while there is no Main (it leads then); Micro never. */
export const amberOf = (row, d) => (row.main.side ? d === 'main' && row.main.risk === true : d === 'middle' && (row.middle.phase === 'weakening' || row.middle.phase === 'ending'));

/** The strength 0 – 99 of a number`],
  ['analyzers/trend.js', "import { nextState } from './trendLife.js';", "import { nextState, atRisk } from './trendLife.js';"],
  ['analyzers/trend.js', '    lower = row[d].side;\n  }\n', '    lower = row[d].side;\n  }\n  row.main.risk = atRisk(row, prev?.main ?? null);\n'],
  ['ui/adxDraw.js', "import { TREND_DEPTHS } from '../analyzers/trend.js';", "import { TREND_DEPTHS } from '../analyzers/trend.js';\nimport { amberOf } from '../analyzers/trendLife.js';"],
  ['ui/adxDraw.js', 'export function adxWord(d, q) {', 'export function adxWord(d, q, amber = false) {'],
  ['ui/adxDraw.js', "to, amber: q.phase === 'weakening' || q.phase === 'ending',", 'to, amber,'],
  ['ui/adxDraw.js', 'adxWord(d, adx.last[d])', 'adxWord(d, adx.last[d], amberOf(adx.last, d))'],
  ['ui/adxDraw.js', "const run = q.phase === 'ending' ? 1 : q.phase === 'weakening' ? 0.55 : 0, full =", "const run = amberOf(p.row, d) ? 1 : 0, full ="],
  ['ui/adxDraw.js', '* (run === 1 ? 0.75 : 1)', "* (q.phase === 'ending' ? 0.75 : 1)"],
  ['ui/adxDraw.js', "side: -q.side, run: 1, dot: 'ring'", "side: -q.side, run: d === 'main' ? 1 : 0, dot: 'ring'"],
  ['ui/adxCard.js', "import { TREND_PHASES } from '../analyzers/trendLife.js';", "import { TREND_PHASES, amberOf } from '../analyzers/trendLife.js';"],
  ['ui/adxCard.js', 'const mark = (x, my, s, q, ink = tone(q.side)) => {', 'const mark = (x, my, s, q, ink = tone(q.side), amber = false) => {'],
  ['ui/adxCard.js', "else if (q.phase === 'weakening') { path(0.92);", 'else if (amber) { path(0.92);'],
  ['ui/adxCard.js', 'c.strokeStyle = q.side ? T.warn : tone(side);', 'c.strokeStyle = q.side && amber ? T.warn : tone(side);'],
  ['ui/adxCard.js', 'MARKS.size[j] * u, q[d]));', 'MARKS.size[j] * u, q[d], undefined, amberOf(q, d)));'],
  ['ui/adxCard.js', "const out = main.phase === 'ending' || main.phase === 'weakening';", 'const out = main.risk === true;'],
];

const D = 'ui/pipDraw.js';
/** What every look has: the SETUP's word and sign, POWER's three steps, CANDLE by itself. */
const WORDS = [
  [D, "  running: { word: () => 'MOMENTUM ON'", "  setup: { word: (d) => `${d > 0 ? 'BUY' : 'SELL'} SETUP`, color: (d) => rsiSide(d) },\n  running: { word: () => 'MOMENTUM ON'"],
  [D, "    strong: typeof x.strong === 'boolean' ? x.strong : null,", '    power: [0, 1, 2].includes(x.power) ? x.power : null, candle: x.candle === true,'],
  [D, "  else if (state === 'cancelled') cross(c, x, y, s, color);\n", "  else if (state === 'setup') eye(c, x, y, 1.15 * s, color, m.dev);\n  else if (state === 'cancelled') cross(c, x, y, s, color);\n"],
  [D, '/** The small words under the state: whether', `/** An eye of size s centred at (x, y), "look for yourself": its pupil filled, or a ring until its candle closed. */
function eye(c, x, y, s, color, hollow = false) {
  const w = 0.44 * s, h = 0.42 * s;
  c.strokeStyle = color; c.lineWidth = Math.max(1.5, 0.12 * s); c.lineJoin = 'round';
  c.beginPath(); c.moveTo(x - w, y); c.quadraticCurveTo(x, y - 1.35 * h, x + w, y); c.quadraticCurveTo(x, y + 1.35 * h, x - w, y); c.closePath(); c.stroke();
  dot(c, x, y, (hollow ? 0.12 : 0.17) * s, color, hollow);
}
/** The small words under the state: whether`],
  [D, "  if (m.state === 'entry') return m.ago ?", "  if (m.state === 'setup' && !m.ago) return 'CHECK CHART';\n  if (m.state === 'entry' || m.state === 'setup') return m.ago ?"],
  [D, "const fired = state === 'entry' || state === 'running' || state === 'weak',", "const fired = state === 'entry' || state === 'setup' || state === 'running' || state === 'weak',"],
  [D, 'enough = fired || (!dead && m.strong);', "power = dead || (m.power == null && !fired) ? null : state === 'setup' || state === 'pullback' || state === 'waiting' ? m.power : 2;"],
  [D, "value: enough ? 'ENOUGH' : dead || m.strong == null ? '––' : 'LOW', ok: enough ? 1 : 0 },", "power, value: power == null ? '––' : POWER[power], ok: power ? 1 : 0 },"],
  // a SETUP's chip: as light as a pullback's, with a thin solid edge; an entry's stays the only filled one
  [D, 'edge: !m || m.dev || sure || m.state === \'weak\' ? ink : null, dash: !m || m.dev });', "edge: !m || m.dev || sure || m.state === 'weak' ? ink : m.state === 'setup' ? alpha(ink, 0.6) : null, dash: !m || m.dev });"],
  [D, "value: !fired ? 'NOT YET' : m.wait ? 'WAITS' : dev ? 'ON CLOSE' : 'YES', ok: !fired ? 0 : dev ? 0.5 : 1 },", "value: !fired ? (state === 'pullback' && m.candle ? 'YES' : 'NOT YET') : m.wait ? 'WAITS' : dev ? 'ON CLOSE' : 'YES', ok: !fired ? (state === 'pullback' && m.candle ? 1 : 0) : dev ? 0.5 : 1 },"],
  [D, '/** The four questions right of the state:', "/** POWER's three steps: under a setup's, a setup's, an entry's. */\nconst POWER = Object.freeze(['LOW', 'HALF', 'ENOUGH']);\n/** The four questions right of the state:"],
  [D, 'fill: alpha(ink, ok ? 0.2 : 0.08),', 'fill: alpha(ink, ok ? (power === 1 ? 0.13 : 0.2) : 0.08),'],
  [D, "function rsiCell(c, { name, value, ok, side }, x, r, w, k) {", 'function rsiCell(c, { name, value, ok, side, power, need }, x, r, w, k) {'],
];
/** POWER's sign: three bars like a phone's signal, as many lit as its step. */
const BARS = [
  [D, '/** One question from x, w wide (rsiCells). */', `/** Three rising bars of size s centred at (x, y), the first \`lit\` of them lit: POWER's step, as a phone shows its signal. */
function signal(c, x, y, s, lit, color) {
  for (const q of [0, 1, 2]) {
    const h = (0.42 + 0.29 * q) * s, w = 0.24 * s;
    roundRect(c, x + (q - 1) * 0.35 * s - w / 2, y + 0.5 * s - h, w, h, 0.06 * s);
    c.fillStyle = q < lit ? color : 'rgba(255,255,255,0.20)'; c.fill();
  }
}
/** One question from x, w wide (rsiCells). */`],
  [D, '  else if (ok === 1) tick(c, x0 + nw + 0.26 * h * k, y, 0.32 * h * k, ink);', '  else if (power != null) signal(c, x0 + nw + 0.26 * h * k, y, 0.34 * h * k, power + 1, ink);\n  else if (ok === 1) tick(c, x0 + nw + 0.26 * h * k, y, 0.32 * h * k, ink);'],
];
/** What a pullback still needs, said by name under its state, and those cards' edges lit. */
const NEEDS = [
  [D, '/** The small words under the state: whether', `/** The questions a running pullback still has open: the cards' names. */
const rsiNeeds = (m) => (m?.state === 'pullback' ? rsiCells(m).filter((q) => !q.ok).map((q) => q.name) : []);
/** The small words under the state: whether`],
  [D, "  return (m.state === 'cancelled' && RSI_REASONS", "  const need = rsiNeeds(m);\n  if (need.length) return `NEEDS ${need.length > 2 ? '3 MORE' : need.join(' + ')}`;\n  return (m.state === 'cancelled' && RSI_REASONS"],
];
/** An entry's card has a dashed edge only while it is not closed; the look B gives the open cards of a pullback an edge of their own. */
const OPEN = [
  [D, 'edge: ok === 0.5 ? ink : null, dash: true });', "edge: ok === 0.5 ? ink : need ? 'rgba(255,255,255,0.5)' : null, dash: ok === 0.5 });"],
  [D, '  rsiCells(m).forEach((cell, i) => rsiCell(c, cell,', '  const open = rsiNeeds(m);\n  rsiCells(m).forEach((cell, i) => rsiCell(c, { ...cell, need: open.includes(cell.name) },'],
  [D, 's, ok ? T.text : T.muted, { maxW: w - sign });\n  if (ok < 0)', 's, ok || need ? T.text : T.muted, { maxW: w - sign });\n  if (ok < 0)'],
];
/** The look C: a wheel of four parts in the state's place while a pullback runs, one part a card. */
const WHEEL = [
  [D, "  else if (state === 'pullback') stepArrow(c, x - 0.42 * s, y, 0.85 * s, d, color);\n  else if (state === 'setup')", `  else if (state === 'pullback' || state === 'setup') {
    const cells = rsiCells(m), R = 0.5 * s;
    c.lineCap = 'butt';
    cells.forEach((q, i) => {
      const a = -Math.PI / 2 + (i * Math.PI) / 2;
      c.beginPath(); c.arc(x, y, R, a + 0.14, a + Math.PI / 2 - 0.14);
      c.strokeStyle = q.ok ? color : 'rgba(255,255,255,0.22)'; c.lineWidth = 0.24 * s; c.stroke();
    });
    dot(c, x, y, 0.13 * s, state === 'setup' ? color : 'rgba(255,255,255,0.22)', m.dev);
  } else if (state === 'setup')`],
];
export const LOOKS = { A: WORDS, B: [...WORDS, ...BARS, ...NEEDS, ...OPEN], C: [...WORDS, ...BARS, ...NEEDS, ...WHEEL] };
export const PICK = 'B';

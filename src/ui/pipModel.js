import { PREDICT } from '../config.js';
import { num, usd, NA } from './format.js';
import { REASONS } from '../predict/decision.js';

/*
 * What the phone's floating window shows: ONE decision for the running 5-minute candle.
 * Pure functions, no DOM: src/predict/predictor.js read() goes in, short texts come out,
 * src/ui/pipDraw.js paints them. Read in 2–3 seconds, top to bottom:
 *
 *   LIVE        $91,234                     03:12   ← data state · price · time left
 *   ▕████████████▒▒▒▒▒▒▒▒▒▒▒▒▒▒░░░░░▏                ← candle progress; bright = entry window
 *        UP          63% UP                         ← decision (green / red / grey)
 *                    edge +13 · need 50%            ← probability vs break-even
 *                    buy ≤ 57¢ · Win ≥ 1.76         ← most to pay per share (= least "Win" per 1 USDT)
 *   Open $91,200 · +$34 · +0.6σ                     ← distance from the strike
 *   15m ▲ +1.2σ   1h ▼ −0.4σ   model ✓             ← bigger-timeframe context
 */
const finite = (x) => x != null && Number.isFinite(x);

/** Time left: "mm:ss". */
export function timeLeft(sec) {
  if (!finite(sec)) return '--:--';
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/** "+$123" / "-$45" / "$0": whole dollars. */
export function dollars(x) {
  if (!finite(x)) return NA;
  const r = Math.round(x);
  return `${r > 0 ? '+' : r < 0 ? '-' : ''}$${num(Math.abs(r), 0)}`;
}

const signedNum = (x, d = 1) => (finite(x) ? `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x).toFixed(d)}` : NA);
const pctOf = (p) => `${Math.round(p * 100)}%`;
const cents = (p) => `${Math.max(1, Math.min(99, Math.floor(p * 100)))}¢`;

/**
 * Binance's One-Tap shows "Win" for 1 USDT (what you get back if right). A share bought at
 * price q returns 1 / q per 1 USDT, so "buy ≤ 58¢" is the same as "Win ≥ 1.73" — the number
 * the trader sees on the button, no conversion needed. Rounded UP so it never looks cheaper.
 */
export function minWin(maxPrice) {
  const q = Math.max(0.01, Math.min(0.99, Math.floor(maxPrice * 100) / 100));
  return (Math.ceil((1 / q) * 100) / 100).toFixed(2);
}

/** Connection state of the 5-minute engine: LIVE / SYNCING / STALE / OFFLINE / CONNECTING. */
export function stateOf(feed) {
  if (!feed) return { text: 'CONNECTING', tone: 'bear' };
  if (feed.connection === 'offline') return { text: 'OFFLINE', tone: 'bear' };
  if (feed.connection !== 'live') return { text: 'CONNECTING', tone: 'bear' };
  if (!feed.synced) return { text: 'SYNCING', tone: 'warn' };
  if (!feed.live) return { text: 'STALE', tone: 'warn' };
  return { text: 'LIVE', tone: 'bull' };
}

/** Entry window: where the candle is relative to [fromSec, toSec]. */
export function entryOf(elapsedSec, entry = PREDICT.entry) {
  if (!finite(elapsedSec)) return { open: false, text: 'WAIT', tone: 'na' };
  if (elapsedSec < entry.fromSec) return { open: false, text: 'OPENING', tone: 'warn' };
  if (elapsedSec > entry.toSec) return { open: false, text: 'ENTRY CLOSED', tone: 'na' };
  return { open: true, text: `ENTRY ${timeLeft(entry.toSec - elapsedSec)}`, tone: 'bull' };
}

/** One context chip from a trend feature (in sigmas): "15m ▲ +1.2σ". */
function chip(label, x) {
  if (!finite(x)) return { label, arrow: '·', text: NA, tone: 'na' };
  const arrow = x >= 0.5 ? '▲' : x <= -0.5 ? '▼' : '–';
  const tone = x >= 0.5 ? 'bull' : x <= -0.5 ? 'bear' : 'na';
  return { label, arrow, text: `${signedNum(x)}σ`, tone };
}

/**
 * r: M5Predictor.read() (or null). feed: { connection, synced, live } of the M5 engine.
 * Returns everything drawPip() needs, plus `key`: a string that changes only when something
 * visible changes (the window is repainted only then, and once a second for the clock).
 */
export function pipModel(r, feed) {
  const P = PREDICT;
  const state = stateOf(feed);
  const d = r?.display ?? null;
  const live = state.text === 'LIVE' && Boolean(r?.live);
  const entry = entryOf(r?.elapsedSec, r?.entry ?? P.entry);
  const be = d?.breakEven ?? 1 / (1 + (r?.payout ?? P.payout));

  let decision, prob = NA, probTone = 'na', edge = '', maxPrice = '', reason = '';
  if (!live) {
    decision = { text: state.text === 'LIVE' ? 'STALE' : state.text, tone: 'na' };
    edge = 'signal hidden';
    reason = REASONS.stale;
  } else if (d?.state === 'UP' || d?.state === 'DOWN') {
    const up = d.state === 'UP';
    decision = { text: d.state, tone: up ? 'bull' : 'bear' };
    prob = `${pctOf(d.pSide)} ${d.state}`;
    probTone = decision.tone;
    edge = `edge ${signedNum(d.edge * 100, 0)} · need ${pctOf(be)}`;
    maxPrice = `buy ≤ ${cents(d.maxPrice)} · Win ≥ ${minWin(d.maxPrice)}`;
  } else {
    decision = { text: 'NO TRADE', tone: 'na' };
    if (d && finite(d.pSide)) {
      prob = `${pctOf(d.pSide)} ${d.side}`;
      edge = `edge ${signedNum(d.edge * 100, 0)} · need ${pctOf(be)}`;
    }
    reason = REASONS[d?.reason] ?? REASONS.warmup;
  }

  const v = r?.pred?.features?.values;
  const strike = finite(r?.strike) ? `Open ${usd(r.strike, 0)}` : 'Open N/A';
  const diff = finite(r?.diff) ? `${dollars(r.diff)} · ${signedNum(r.sigmaMove)}σ` : NA;
  const diffTone = !finite(r?.diff) ? 'na' : Math.round(r.diff) > 0 ? 'bull' : Math.round(r.diff) < 0 ? 'bear' : 'warn';
  const progress = finite(r?.elapsedSec) ? Math.min(1, Math.max(0, r.elapsedSec / P.candleSec)) : null;
  const ent = r?.entry ?? P.entry;

  const m = {
    state,
    live,
    price: finite(r?.price) ? usd(r.price, 0) : NA,
    timer: timeLeft(r?.remainingSec),
    progress,
    entryFrom: ent.fromSec / P.candleSec,
    entryTo: ent.toSec / P.candleSec,
    entry,
    decision, prob, probTone, edge, maxPrice, reason,
    strike, diff, diffTone,
    context: [chip('15m', v?.trend15), chip('1h', v?.trend60)],
    model: r?.model === 'fitted' ? 'model ✓' : 'base model',
  };
  m.key = [state.text, m.price, m.timer, decision.text, prob, edge, maxPrice, reason, strike, diff,
    m.context.map((c) => c.text).join(), m.model, entry.text].join('|');
  return m;
}

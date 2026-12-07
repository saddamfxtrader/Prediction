import { TIMEFRAMES, TIMEFRAME_ORDER } from '../config.js';
import { num, signed, usd, pct, NA, velocityText, velocityTone } from './format.js';

/*
 * Data for the mobile floating window (video Picture-in-Picture). Pure functions, no DOM:
 * the dashboards hand in what they already computed (Dashboard.pipInfo()), this file turns
 * it into short texts and numbers, and src/ui/pipDraw.js paints them.
 *
 * Per timeframe it keeps what the Master Meter says and what qualifies it, so the window
 * can be read without opening a dashboard: bias, score, gauge, how many sections agree,
 * the caution flag, the Close Estimate, time left, and the change from the open.
 */
const finite = (x) => x != null && Number.isFinite(x);
const TONE = { Bullish: 'bull', Bearish: 'bear', Balanced: 'warn' };
const LEAN = { bull: 'bull', bear: 'bear', even: 'warn' };

/**
 * Time left in the candle, short enough for a small window:
 * "3h12m" above one hour (H8, H4), "mm:ss" below it (H1, M15 and the last hour of H8/H4).
 */
export function timeLeft(sec) {
  if (!finite(sec)) return NA;
  const s = Math.max(0, Math.floor(sec));
  const two = (x) => String(x).padStart(2, '0');
  if (s > 3600) return `${Math.floor(s / 3600)}h${two(Math.floor((s % 3600) / 60))}m`;
  return `${two(Math.floor(s / 60))}:${two(s % 60)}`;
}

/** "+$123" / "-$45" / "$0": the dollar change from the open, whole dollars. */
export function dollars(x) {
  if (!finite(x)) return NA;
  const r = Math.round(x);
  return `${r > 0 ? '+' : r < 0 ? '-' : ''}$${num(Math.abs(r), 0)}`;
}

/**
 * The one caution that matters most right now, in the same order as the Master Meter's
 * caution line (masterBias): no data yet, a turn may be starting, volatility expanding,
 * early in the candle. null when the reading has no caution.
 */
export function flagOf(m, regime) {
  if (!m?.ready) return { text: 'WAIT', tone: 'na', why: m?.caution || 'Waiting for enough data.' };
  if (m.turning) return { text: 'TURN?', tone: 'warn', why: 'Fast sections point the other way: a turn may be starting.' };
  if (regime === 'Expanding') return { text: 'VOL↑', tone: 'warn', why: 'Volatility is expanding: scores can flip quickly.' };
  if (m.early) return { text: 'EARLY', tone: 'warn', why: 'Early in the candle: low reliability.' };
  return null;
}

/** "7/10 agree · 72%" when a side leads; "Bull 40% · Bear 35%" of the weight when Balanced. */
export function agreeOf(m) {
  if (!m?.ready || !m.lean) return '';
  if (m.agree) return `${m.agree.n}/${m.agree.total} agree · ${m.agree.weight}%`;
  return `Bull ${m.lean.bull}% · Bear ${m.lean.bear}%`;
}

/** One timeframe's cell. info: Dashboard.pipInfo(). */
export function frameOf(info) {
  const m = info?.model ?? null;
  const s = info?.snap ?? null;
  const id = info?.id ?? 'H1';
  const ready = Boolean(m?.ready);
  const side = ready ? m.side : null;
  const diff = s ? s.current - s.open : null;
  const p = ready && finite(m.bull?.close) && finite(m.bear?.close) && finite(m.neutral)
    ? { red: m.bear.close, neutral: m.neutral, green: m.bull.close } : null;
  return {
    id,
    label: info?.label ?? id,
    threshold: TIMEFRAMES[id]?.meter.sideEnter ?? 15,
    live: Boolean(info?.live),
    ready,
    side,
    bias: side ? side.toUpperCase() : NA,
    tone: TONE[side] ?? 'na',
    net: ready && finite(m.net) ? m.net : null,
    score: ready && finite(m.net) ? signed(Math.round(m.net), 0) : NA,
    // speed of the score over the last short window, drawn beside the bias: "▼-20"
    vel: ready && m.velocity ? { text: velocityText(m.velocity), tone: velocityTone(m.velocity) } : null,
    // the small triangle on the arc: fast sections + lean + Close Estimate, as in the big meter
    pointer: ready && m.pointer && finite(m.pointer.net) ? { net: m.pointer.net, tone: TONE[m.pointer.side] ?? 'na' } : null,
    // under the arc ends, as in the big meter: share of the score points, and the leaning weight (W)
    ends: ready && m.share ? {
      bear: `${m.share.bear}%`, bull: `${m.share.bull}%`,
      bearW: `W ${finite(m.bear?.weight) ? `${m.bear.weight}%` : NA}`,
      bullW: `W ${finite(m.bull?.weight) ? `${m.bull.weight}%` : NA}`,
    } : null,
    agree: agreeOf(m),
    flag: flagOf(m, s?.regime),
    close: p,
    red: p ? `R ${pct(p.red * 100, 0)}` : 'R N/A',
    green: p ? `G ${pct(p.green * 100, 0)}` : 'G N/A',
    change: dollars(diff),
    changePct: s ? signed(s.changePct, 2, '%') : NA,
    changeTone: !finite(diff) ? 'na' : Math.round(diff) > 0 ? 'bull' : Math.round(diff) < 0 ? 'bear' : 'flat',
    timer: timeLeft(info?.remainingSec),
    progress: finite(info?.progress) ? Math.min(1, Math.max(0, info.progress)) : null,
    dots: (m?.rows ?? []).map((r) => LEAN[r.lean] ?? 'na'),
  };
}

/** 'Bullish' or 'Bearish' when every timeframe shows that side, else null. */
export function alignmentOf(sides) {
  if (!sides.length) return null;
  if (sides.every((x) => x === 'Bullish')) return 'Bullish';
  if (sides.every((x) => x === 'Bearish')) return 'Bearish';
  return null;
}

/**
 * The banner at the top: "▲ ALL 4 BULLISH", "▼ ALL 4 BEARISH" or "MIXED ▲2 ▼1 =1"
 * (▲ Bullish, ▼ Bearish, = Balanced, ? no reading yet). `short` is for a narrow window.
 */
export function alignBanner(frames) {
  const sides = frames.map((f) => f.side);
  const count = (x) => sides.filter((s) => s === x).length;
  const counts = { bull: count('Bullish'), bear: count('Bearish'), balanced: count('Balanced'), na: count(null) };
  const side = alignmentOf(sides);
  const n = frames.length;
  if (side === 'Bullish') return { side, counts, tone: 'bull', text: `▲ ALL ${n} BULLISH`, short: `▲ ALL ${n}` };
  if (side === 'Bearish') return { side, counts, tone: 'bear', text: `▼ ALL ${n} BEARISH`, short: `▼ ALL ${n}` };
  if (counts.na === n) return { side, counts, tone: 'na', text: 'WAITING FOR DATA', short: 'WAIT' };
  const short = `▲${counts.bull} ▼${counts.bear} =${counts.balanced}${counts.na ? ` ?${counts.na}` : ''}`;
  return { side, counts, tone: 'mixed', text: `MIXED ${short}`, short };
}

const STATE_RANK = { Offline: 4, Connecting: 3, Stale: 2, Syncing: 1, Live: 0 };

/**
 * Everything the floating window shows. infos: Dashboard.pipInfo() of H8, H4, H1, M15
 * (none = four N/A cells). The feed is shared, so the header shows the worst connection
 * state of the four.
 */
export function pipModel(infos = []) {
  const frames = (infos.length ? infos : TIMEFRAME_ORDER.map((id) => ({ id, label: id }))).map(frameOf);
  let state = infos.length ? 'Live' : 'Connecting', stateTone = infos.length ? 'bull' : 'bear';
  for (const i of infos) {
    if ((STATE_RANK[i?.state] ?? 3) > (STATE_RANK[state] ?? 0)) { state = i?.state ?? 'Connecting'; stateTone = i?.stateTone ?? 'bear'; }
  }
  const current = infos.find((i) => finite(i?.snap?.current))?.snap.current;
  return {
    price: usd(current, 0),
    state,
    stateTone,
    live: frames.length > 0 && frames.every((f) => f.live),
    align: alignBanner(frames),
    frames,
  };
}

/**
 * When to sound the "all four timeframes agree" alert.
 * - Rings once when all four become Bullish (or all four Bearish), never again while they stay so.
 * - The opposite alignment (all Bullish → all Bearish) rings straight away.
 * - The same alignment rings again only after a real change in between: some timeframe was
 *   Balanced or on the other side for at least `rearmMs` (default 30 s), so a one-second
 *   flicker does not ring twice. A timeframe without a reading yet (N/A, e.g. the first
 *   seconds of a new candle) is not a change.
 * - Nothing rings, and nothing re-arms, while the data is not live (offline, stale, syncing).
 */
export class AlignAlert {
  constructor({ rearmMs = 30_000 } = {}) {
    this.rearmMs = rearmMs;
    this.last = null;     // side of the last alert
    this.armed = true;
    this.breakAt = null;  // when the current real change began
  }

  /** sides: one per timeframe. Returns 'Bullish' | 'Bearish' when the sound should play now. */
  update(sides, now, live = true) {
    if (!live) return null;
    const aligned = alignmentOf(sides);
    if (aligned) {
      this.breakAt = null;
      if (!this.armed && aligned === this.last) return null;
      this.armed = false;
      this.last = aligned;
      return aligned;
    }
    if (this.armed) return null;
    const changed = sides.some((x) => x && x !== this.last);
    if (!changed) { this.breakAt = null; return null; }
    this.breakAt ??= now;
    if (now - this.breakAt >= this.rearmMs) { this.armed = true; this.breakAt = null; }
    return null;
  }
}

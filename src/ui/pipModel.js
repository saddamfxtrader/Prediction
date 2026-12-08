import { TIMEFRAMES, TIMEFRAME_ORDER } from '../config.js';
import { signed, usd, pct, num, NA, velocityText } from './format.js';

/*
 * Data for the mobile floating window (video Picture-in-Picture). Pure functions, no DOM:
 * the dashboards hand in what they already computed (Dashboard.pipInfo()), this file turns
 * it into short texts and numbers, and src/ui/pipDraw.js paints them.
 *
 * Per timeframe it keeps what the Master Meter says and what qualifies it, so the window
 * can be read without opening a dashboard: bias, score, gauge, how much of the weight agrees,
 * the caution flag, the Close Estimate, time left, and the change from the open.
 * Every number is shown once: the change from the open in dollars only (its % says the
 * same), the agreement as the share of the weight only (the ten squares already show the
 * count).
 */
const finite = (x) => x != null && Number.isFinite(x);
const TONE = { Bullish: 'bull', Bearish: 'bear', Balanced: 'warn' };
const LEAN = { bull: 'bull', bear: 'bear', even: 'warn' };

/**
 * The speed arrow is coloured only from this change of the score (points in the short
 * window) on; below it the arrow is grey, so a colour means the score is really moving.
 * A third of the Bullish/Bearish threshold (15). Display choice, not a statistic.
 */
export const VEL_STRONG = 5;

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
 * EARLY is `soft`: it lasts the whole first part of a candle (80 minutes on H8), so the
 * floating window draws it as an outline and keeps the filled yellow for TURN? and VOL↑.
 */
export function flagOf(m, regime) {
  if (!m?.ready) return { text: 'WAIT', tone: 'na', why: m?.caution || 'Waiting for enough data.' };
  if (m.turning) return { text: 'TURN?', tone: 'warn', why: 'Fast sections point the other way: a turn may be starting.' };
  if (regime === 'Expanding') return { text: 'VOL↑', tone: 'warn', why: 'Volatility is expanding: scores can flip quickly.' };
  if (m.early) return { text: 'EARLY', tone: 'warn', soft: true, why: 'Early in the candle: low reliability.' };
  return null;
}

/**
 * "72% agree": the share of the meter weight that leans with the side, when a side leads.
 * "▲29% =71% ▼0%" when Balanced: how the weight leans (▲ bull, = even, ▼ bear, adding to
 * 100), so a fight (▲45 =10 ▼45) and a quiet market (▲10 =85 ▼5) look different.
 * The count of sections is left out: the ten squares under the meter show it.
 */
export function agreeOf(m) {
  if (!m?.ready || !m.lean) return '';
  if (m.agree) return `${m.agree.weight}% agree`;
  return `▲${m.lean.bull}% =${m.lean.even}% ▼${m.lean.bear}%`;
}

/**
 * A Close Estimate whose 95% range is wider than ± this share (0.10 = ±10 points) is rough:
 * it rests on few similar past candles. With 300 of them, G 64% means about 59–69%; with
 * 40 (the least that gives an estimate at all) it means about 49–79%. Display choice.
 */
export const CLOSE_MARGIN = 0.10;

/** Half-width of the 95% range of a share p estimated from n candles (null without both). */
export function closeMargin(p, n) {
  return finite(p) && finite(n) && n > 0 ? 1.96 * Math.sqrt((Math.min(1, Math.max(0, p)) * (1 - Math.min(1, Math.max(0, p)))) / n) : null;
}

/** Zone of the gauge a score is in: 'bull' / 'bear' beyond the threshold, else 'warn' (yellow). */
export const zoneOf = (net, threshold) => (!finite(net) ? 'na' : net >= threshold ? 'bull' : net <= -threshold ? 'bear' : 'warn');

/** One timeframe's cell. info: Dashboard.pipInfo(). */
export function frameOf(info) {
  const m = info?.model ?? null;
  const s = info?.snap ?? null;
  const id = info?.id ?? 'H1';
  const threshold = TIMEFRAMES[id]?.meter.sideEnter ?? 15;
  const ready = Boolean(m?.ready);
  const side = ready ? m.side : null;
  const diff = s ? s.current - s.open : null;
  const net = ready && finite(m.net) ? m.net : null;
  const p = ready && finite(m.bull?.close) && finite(m.bear?.close) && finite(m.neutral)
    ? { red: m.bear.close, neutral: m.neutral, green: m.bull.close } : null;
  const r = p ? Math.round(p.red * 100) : null, g = p ? Math.round(p.green * 100) : null;
  // rough when the leading side's range is wide: few similar past candles ("~64%", faded bar)
  const margin = p ? closeMargin(Math.max(p.red, p.green), m.closeN) : null;
  const rough = margin != null && margin > CLOSE_MARGIN;
  const approx = rough ? '~' : '';
  const d = ready && finite(m.velocity?.delta) ? m.velocity.delta : null;
  return {
    id,
    label: info?.label ?? id,
    threshold,
    live: Boolean(info?.live),
    ready,
    side,
    // without a score the bias says why ("WAIT"), so no separate WAIT flag is needed
    bias: side ? side.toUpperCase() : 'WAIT',
    tone: TONE[side] ?? 'na',
    net,
    score: net != null ? signed(Math.round(net), 0) : NA,
    // the score is coloured by the zone its needle is in: a side kept by hysteresis
    // (Bullish at +12) shows a yellow score under a green BULLISH, i.e. a weakening side
    scoreTone: ready ? zoneOf(net, threshold) : 'na',
    // speed of the score over the last short window: "▼-20"; grey below VEL_STRONG points
    vel: d != null ? { text: velocityText(m.velocity), tone: Math.abs(d) >= VEL_STRONG ? (d > 0 ? 'bull' : 'bear') : 'flat' } : null,
    // the small triangle on the arc: fast sections + lean + Close Estimate, as in the big meter
    pointer: ready && m.pointer && finite(m.pointer.net) ? { net: m.pointer.net, tone: TONE[m.pointer.side] ?? 'na' } : null,
    agree: agreeOf(m),
    flag: ready ? flagOf(m, s?.regime) : null,
    close: p,
    closeRough: rough,
    red: p ? `R ${approx}${pct(p.red * 100, 0)}` : 'R N/A',
    green: p ? `G ${approx}${pct(p.green * 100, 0)}` : 'G N/A',
    // the larger of the two is drawn bright, the other dimmed (null when equal or N/A)
    closeLead: p && r !== g ? (g > r ? 'green' : 'red') : null,
    change: dollars(diff),
    changeTone: !finite(diff) ? 'na' : Math.round(diff) > 0 ? 'bull' : Math.round(diff) < 0 ? 'bear' : 'flat',
    timer: timeLeft(info?.remainingSec),
    progress: finite(info?.progress) ? Math.min(1, Math.max(0, info.progress)) : null,
    dots: (m?.rows ?? []).map((row) => LEAN[row.lean] ?? 'na'),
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
 * (none = four empty cells). The feed is shared, so the header shows the worst connection
 * state of the four; each cell is dimmed on its own when its data is not live.
 */
export function pipModel(infos = []) {
  const frames = (infos.length ? infos : TIMEFRAME_ORDER.map((id) => ({ id, label: id }))).map(frameOf);
  let state = infos.length ? 'Live' : 'Connecting', stateTone = infos.length ? 'bull' : 'bear';
  for (const i of infos) {
    if ((STATE_RANK[i?.state] ?? 3) > (STATE_RANK[state] ?? 0)) { state = i?.state ?? 'Connecting'; stateTone = i?.stateTone ?? 'bear'; }
  }
  // the price of a timeframe whose data is live, if any (a resyncing H8 must not dim it)
  const has = (i) => finite(i?.snap?.current);
  const src = infos.find((i) => i?.live && has(i)) ?? infos.find(has);
  return {
    price: usd(src?.snap.current, 0),
    priceLive: Boolean(src?.live),
    state,
    stateTone,
    live: frames.length > 0 && frames.every((f) => f.live),
    align: alignBanner(frames),
    frames,
  };
}

/** Flags held on: only those that come from data and can blink (EARLY ends on the clock). */
const HOLD_RANK = { 'TURN?': 2, 'VOL↑': 1 };

/**
 * Keeps a caution on screen for `holdMs` (default 10 s) after it cleared, so a TURN? or
 * VOL↑ that blinks on and off every second reads as one steady warning. A higher caution
 * held this way also stays in front of a lower one (TURN? over VOL↑ or EARLY). Nothing is
 * held over a cell without a score (a new candle). The floating window only; the dashboard
 * shows the caution of the moment.
 */
export class FlagHold {
  constructor({ holdMs = 10_000 } = {}) {
    this.holdMs = holdMs;
    this.kept = new Map(); // frame id → { flag, rank, at }
  }

  /** frames: pipModel().frames, changed in place. now: ms. */
  apply(frames, now) {
    for (const f of frames) {
      if (!f.ready) { this.kept.delete(f.id); continue; }
      const rank = HOLD_RANK[f.flag?.text] ?? 0;
      const k = this.kept.get(f.id);
      if (k && k.rank > rank && now - k.at < this.holdMs) { f.flag = k.flag; continue; }
      if (rank) this.kept.set(f.id, { flag: f.flag, rank, at: now });
      else this.kept.delete(f.id);
    }
    return frames;
  }
}

/**
 * When to sound the "all four timeframes agree" alert.
 * - Rings once when all four become Bullish (or all four Bearish), never again while they stay so.
 * - The opposite alignment (all Bullish → all Bearish) rings straight away.
 * - The same alignment rings again only after a real change in between: some timeframe was
 *   Balanced or on the other side for at least `rearmMs` (default 30 s), so a one-second
 *   flicker does not ring twice. A timeframe without a reading yet (N/A, e.g. the first
 *   seconds of a new candle) is not a change.
 * - That moment, when the alignment that rang is really lost, is reported in `lost` (the side
 *   that was lost) for one update, so the window can play a short "it broke" sound: the exit
 *   cue that goes with the entry cue. update() still returns only the alignment sound.
 * - Nothing rings, and nothing re-arms, while the data is not live (offline, stale, syncing).
 */
export class AlignAlert {
  constructor({ rearmMs = 30_000 } = {}) {
    this.rearmMs = rearmMs;
    this.last = null;     // side of the last alert
    this.armed = true;
    this.breakAt = null;  // when the current real change began
    this.lost = null;     // side whose alignment was just lost (this update only)
  }

  /** sides: one per timeframe. Returns 'Bullish' | 'Bearish' when the sound should play now. */
  update(sides, now, live = true) {
    this.lost = null;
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
    if (now - this.breakAt >= this.rearmMs) { this.armed = true; this.breakAt = null; this.lost = this.last; }
    return null;
  }
}

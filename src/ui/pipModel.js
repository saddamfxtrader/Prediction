import { TIMEFRAMES, TIMEFRAME_ORDER } from '../config.js';
import { POSITION_SECTIONS } from '../engine/consensus.js';
import { signed, usd, num, NA, velocityText, VELOCITY_FLAT, upDownPct } from './format.js';

/*
 * Data for the mobile floating window (video Picture-in-Picture). No DOM. The functions are
 * pure; the classes at the end (FlagHold, AlignAlert, AlignAge) keep a few seconds of display
 * memory for the window only (how long a flag or an alignment has stood). The dashboards hand in what they already computed (Dashboard.pipInfo()), this file turns
 * it into short texts and numbers, and src/ui/pipDraw.js paints them.
 *
 * Per timeframe it keeps what the Master Meter says and what qualifies it, so the window
 * can be read without opening a dashboard: bias, score, gauge, how much of the weight agrees,
 * the caution flag, the Close Estimate as Binance Up/Down (UP = the candle closes above its
 * open), the change from the open and the normal move still to come (±$), the latest
 * CHoCH / BOS of the external and internal market structure (where the time left used to be:
 * the progress bar along the top already shows how far the candle is), the score of the
 * nearest resistance and support of the Levels list (under the gauge's red and green ends) and
 * the coloured level triangle on the arc: whether the price is nearer that support or that
 * resistance (srPosition).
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
 * A third of the Bullish/Bearish threshold (15). The dashboard uses the same limit
 * (format.js VELOCITY_FLAT). Display choice, not a statistic.
 */
export const VEL_STRONG = VELOCITY_FLAT;

/**
 * The last part of a candle: from this share of its length on, the progress bar turns
 * yellow, so a candle about to close is seen at a glance (the last 48 minutes of H8, 24 of
 * H4, 6 of H1, 90 seconds of M15). Display choice.
 */
export const LATE = 0.9;

const two = (x) => String(x).padStart(2, '0');

/**
 * How long all four timeframes have agreed, for the banner: "0:45", "12:40", "1h05m".
 * "≥" in front when the start was not seen (AlignAge.exact).
 */
export function ageText(sec, exact = true) {
  if (!finite(sec)) return '';
  const s = Math.max(0, Math.floor(sec));
  const t = s >= 3600 ? `${Math.floor(s / 3600)}h${two(Math.floor((s % 3600) / 60))}m` : `${Math.floor(s / 60)}:${two(s % 60)}`;
  return `${exact ? '' : '≥'}${t}`;
}

/** "+$123" / "-$45" / "$0": the dollar change from the open, whole dollars. */
export function dollars(x) {
  if (!finite(x)) return NA;
  const r = Math.round(x);
  return `${r > 0 ? '+' : r < 0 ? '-' : ''}$${num(Math.abs(r), 0)}`;
}

/**
 * The one caution that matters most right now, in the same order as the Master Meter's
 * caution line (masterBias): no data yet, a turn may be starting, the meter against the Close
 * Estimate (CONFLICT), volatility expanding against the side or both ways, early in the candle.
 * null when the reading has no caution: no filled pill = a clean reading.
 * EARLY is `soft`: it lasts the whole first part of a candle (80 minutes on H8), so the
 * floating window draws it as an outline and keeps the filled yellow for TURN?, CONFLICT and VOL↑.
 * regime: only for a model without `volUp` (older callers): then any expansion is VOL↑.
 */
export function flagOf(m, regime) {
  if (!m?.ready) return { text: 'WAIT', tone: 'na', why: m?.caution || 'Waiting for enough data.' };
  if (m.turning) return { text: 'TURN?', tone: 'warn', why: 'Fast sections point the other way: a turn may be starting.' };
  if (m.conflict) return { text: 'CONFLICT', tone: 'warn', why: m.caution || 'Meter and Close Estimate disagree: no clear trade.' };
  if (m.volUp ?? regime === 'Expanding') return { text: 'VOL↑', tone: 'warn', why: 'Volatility is expanding against the side or both ways: scores can flip quickly.' };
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

/**
 * The ten section squares in two groups: where price is (VWAP, Structure, Price), a gap,
 * then the seven that measure participation. Left green and right red or yellow = "price is
 * up, but nobody is pushing". The floating window only; the dashboard keeps its order.
 */
export function dotsOf(rows = []) {
  const pos = POSITION_SECTIONS.map((id) => rows.find((r) => r.id === id)).filter(Boolean);
  const rest = rows.filter((r) => !POSITION_SECTIONS.includes(r.id));
  return { dots: [...pos, ...rest].map((row) => LEAN[row.lean] ?? 'na'), split: pos.length && rest.length ? pos.length : 0 };
}

/** "±$310": a normal (1σ) move from now to the close; '' without one. */
export function riskText(x) {
  return finite(x) && x > 0 ? `±$${num(Math.round(x), 0)}` : '';
}

/** +1 / −1 / 0 from a structure direction (anything else = 0: no event yet). */
const dirOf = (x) => (x === 1 || x === -1 ? x : 0);

/**
 * The two market-structure rows of a cell (src/analyzers/structure.js), both from the
 * timeframe's own finished candles: E = external (large swings, 21-candle fractals), I =
 * internal (small swings, 5-candle fractals), each with the direction of its latest CHoCH and
 * BOS: +1 bullish, −1 bearish, 0 none yet (or no data).
 * bosOld: the BOS points against the CHoCH, so it came BEFORE it (drawn grey). A CHoCH turns
 * the trend to its own side, and every later break that way is a BOS, every break the other
 * way a new CHoCH: so after the latest CHoCH no BOS against it can have happened. The CHoCH is
 * then the latest event and its arrow the trend now. A BOS the same way as the CHoCH (the
 * trend went on) or without a CHoCH is current.
 */
export function smcOf(smc) {
  const row = (key, x) => {
    const choch = dirOf(x?.choch), bos = dirOf(x?.bos);
    return { key, choch, bos, bosOld: choch !== 0 && bos !== 0 && bos !== choch };
  };
  return [row('E', smc?.external), row('I', smc?.internal)];
}

/**
 * The nearest support and resistance of the Levels list, as drawn under the gauge's green and
 * red ends: { score, key } (key = strength category of the Levels list), null = none on that side.
 */
export function srOf(sr) {
  const one = (z) => (z && finite(z.score) ? { score: Math.round(z.score), key: z.key ?? null } : null);
  return { support: one(sr?.support), resistance: one(sr?.resistance) };
}

/**
 * Where the price sits between the nearest resistance and support (the same two levels as the
 * R and S badges): the coloured level triangle on the arc of both meters. Shown only.
 *   net = (dR − dS) / (dR + dS) × 100, dS = price − support, dR = resistance − price:
 *   0 = halfway (the middle of the arc); nearer the support = toward S, the green end (+100 at
 *   the support); nearer the resistance = toward R, the red end (−100 at the resistance). The
 *   nearer the level, the nearer the end.
 * null (no triangle) when a side has no level, or without a price. The place of the moment: the
 * dashboard holds a level through a test and smooths the triangle (LevelTracker, levelView.js).
 */
export function srPosition(sr, price) {
  const s = sr?.support?.price, r = sr?.resistance?.price;
  if (!finite(s) || !finite(r) || !finite(price)) return null;
  const toSupport = Math.max(0, price - s), toResistance = Math.max(0, r - price);
  const gap = toSupport + toResistance;
  if (!(gap > 0)) return null;
  return { net: ((toResistance - toSupport) / gap) * 100, toSupport, toResistance };
}

/** Zone of the gauge a score is in: 'bull' / 'bear' beyond the threshold, else 'warn' (yellow). */
export const zoneOf = (net, threshold) => (!finite(net) ? 'na' : net >= threshold ? 'bull' : net <= -threshold ? 'bear' : 'warn');

/**
 * One timeframe's cell. info: Dashboard.pipInfo().
 * @returns {import('../types.js').PipFrame}
 */
export function frameOf(info) {
  const m = info?.model ?? null;
  const s = info?.snap ?? null;
  const id = info?.id ?? 'H1';
  const threshold = TIMEFRAMES[id]?.meter.sideEnter ?? 15;
  const ready = Boolean(m?.ready);
  const side = ready ? m.side : null;
  const diff = s ? s.current - s.open : null;
  const net = ready && finite(m.net) ? m.net : null;
  // Close Estimate as Binance Up/Down: UP = closes above the open (a tie counts half each)
  const p = ready && finite(m.bull?.close) && finite(m.bear?.close) ? { down: m.bear.close, up: m.bull.close } : null;
  // whole percentages that add to 100 (UP rounded, DN the rest)
  const shown = p ? upDownPct(p.up) : null;
  const dn = shown?.down ?? null, upR = shown?.up ?? null;
  // rough when the leading side's range is wide: few similar past candles ("~64%", faded bar)
  const margin = p ? closeMargin(Math.max(p.down, p.up), m.closeN) : null;
  const rough = margin != null && margin > CLOSE_MARGIN;
  const approx = rough ? '~' : '';
  const late = finite(info?.progress) && info.progress >= LATE;
  const grouped = dotsOf(m?.rows ?? []);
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
    // the small triangle on the arc: the fast sections' score, as in the big meter
    pointer: ready && m.pointer && finite(m.pointer.net) ? { net: m.pointer.net, tone: TONE[m.pointer.side] ?? 'na' } : null,
    agree: agreeOf(m),
    flag: ready ? flagOf(m, s?.regime) : null,
    close: p,
    closeRough: rough,
    down: p ? `DN ${approx}${dn}%` : 'DN N/A',
    up: p ? `UP ${approx}${upR}%` : 'UP N/A',
    // the larger of the two is drawn bright, the other dimmed (null when equal or N/A)
    closeLead: p && dn !== upR ? (upR > dn ? 'up' : 'down') : null,
    change: dollars(diff),
    changeTone: !finite(diff) ? 'na' : Math.round(diff) > 0 ? 'bull' : Math.round(diff) < 0 ? 'bear' : 'flat',
    // the normal move still to come: is the change from the open a real cushion?
    risk: ready ? riskText(m.closeRange) : '',
    progress: finite(info?.progress) ? Math.min(1, Math.max(0, info.progress)) : null,
    // the last 10% of the candle: progress bar in yellow, and the Close Estimate drawn
    // larger (near the close it says more than the meter)
    late,
    // latest CHoCH / BOS of the external (E) and internal (I) structure
    smc: smcOf(info?.smc),
    // score of the nearest resistance (under the red end) and support (under the green end)
    sr: srOf(info?.sr),
    // the coloured level triangle: is the price nearer the support (toward S) or the resistance
    // (toward R)? As the dashboard tracks it (held, smoothed), else read from the two levels
    level: info && 'level' in info ? info.level ?? null : srPosition(info?.sr, s?.current),
    dots: grouped.dots,
    dotSplit: grouped.split,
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
 * age: AlignAge.update() of the same sides; with it the alignment says how long it has
 * stood, "▲ ALL 4 BULLISH · 2:15" (short "▲ ALL 4 · 2:15"; tiny "▲ 2:15" for a tall narrow
 * window, where only an alignment fills the banner with its colour), so a fresh one and an
 * old one look different.
 */
export function alignBanner(frames, age = null) {
  const sides = frames.map((f) => f.side);
  const count = (x) => sides.filter((s) => s === x).length;
  const counts = { bull: count('Bullish'), bear: count('Bearish'), balanced: count('Balanced'), na: count(null) };
  const side = alignmentOf(sides);
  const n = frames.length;
  const since = side && age?.side === side ? ageText(age.sec, age.exact) : '';
  const tail = since ? ` · ${since}` : '';
  const tiny = (arrow) => (since ? `${arrow} ${since}` : `${arrow} ALL ${n}`);
  if (side === 'Bullish') return { side, counts, since, tone: 'bull', text: `▲ ALL ${n} BULLISH${tail}`, short: `▲ ALL ${n}${tail}`, tiny: tiny('▲') };
  if (side === 'Bearish') return { side, counts, since, tone: 'bear', text: `▼ ALL ${n} BEARISH${tail}`, short: `▼ ALL ${n}${tail}`, tiny: tiny('▼') };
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
const HOLD_RANK = { 'TURN?': 3, CONFLICT: 2, 'VOL↑': 1 };

/**
 * Keeps a caution on screen for `holdMs` (default 10 s) after it cleared, so a TURN?, CONFLICT
 * or VOL↑ that blinks on and off every second reads as one steady warning. A higher caution
 * held this way also stays in front of a lower one (TURN? over CONFLICT over VOL↑ or EARLY). Nothing is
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
 * How long all four must agree before the entry sound plays (গ৫): a "rang, broke, rang
 * again" cycle in a choppy market is mostly shorter than this. The banner's age still counts
 * from the first moment (AlignAge). Display choice.
 */
export const CONFIRM_MS = 12_000;

/**
 * When to sound the "all four timeframes agree" alert.
 * - Rings once when all four have been Bullish (or all four Bearish) for `confirmMs`
 *   (default CONFIRM_MS, 12 s), never again while they stay so. heldMs (optional): how long
 *   the alignment has already stood (AlignAge), so opening the window on an old one rings at once.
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
  constructor({ rearmMs = 30_000, confirmMs = CONFIRM_MS } = {}) {
    this.rearmMs = rearmMs;
    this.confirmMs = confirmMs;
    this.last = null;     // side of the last alert
    this.armed = true;
    this.breakAt = null;  // when the current real change began
    this.lost = null;     // side whose alignment was just lost (this update only)
    this.pending = null;  // an alignment waiting for confirmMs: { side, at }
  }

  /** sides: one per timeframe. Returns 'Bullish' | 'Bearish' when the sound should play now. */
  update(sides, now, live = true, heldMs = null) {
    this.lost = null;
    if (!live) return null;
    const aligned = alignmentOf(sides);
    if (aligned) {
      this.breakAt = null;
      if (!this.armed && aligned === this.last) return null;
      if (this.pending?.side !== aligned) this.pending = { side: aligned, at: now };
      if (Number.isFinite(heldMs)) this.pending.at = Math.min(this.pending.at, now - heldMs);
      if (now - this.pending.at < this.confirmMs) return null;
      this.pending = null;
      this.armed = false;
      this.last = aligned;
      return aligned;
    }
    this.pending = null; // broke before it was confirmed: no sound
    if (this.armed) return null;
    const changed = sides.some((x) => x && x !== this.last);
    if (!changed) { this.breakAt = null; return null; }
    this.breakAt ??= now;
    if (now - this.breakAt >= this.rearmMs) { this.armed = true; this.breakAt = null; this.lost = this.last; }
    return null;
  }
}

/**
 * How long all four timeframes have been on one side, for the banner ("▲ ALL 4 · 2:15").
 * - Timed from the moment all four turned to that side, by the alert's rules (AlignAlert):
 *   a timeframe Balanced or on the other side for less than `rearmMs` (30 s) does not end
 *   it, so a flicker does not restart the clock (nor ring again); a timeframe without a
 *   reading (N/A, a new candle) never ends it; the opposite alignment starts a new clock.
 * - It runs whether or not the floating window is open (VideoPip.observe), so an alignment
 *   that began before the window was opened shows its real age, not 0:00.
 * - `exact` is false when the alignment was already there when first seen: the page has
 *   just opened, or the live data was out of sight for more than `gapMs` (offline, or a
 *   phone that paused the page). It began then or earlier: the banner writes "≥2:15".
 * - Nothing starts or ends while the data is not live.
 */
export class AlignAge {
  constructor({ rearmMs = 30_000, gapMs = 30_000 } = {}) {
    this.rearmMs = rearmMs;
    this.gapMs = gapMs;
    this.side = null;    // the alignment being timed
    this.since = null;   // when it began (ms)
    this.exact = false;  // false: it was already there when first seen
    this.breakAt = null; // when the current real change began
    this.seenAt = null;  // last update with live data
    this.seenOff = { Bullish: false, Bearish: false }; // a timeframe was seen off that side
  }

  /** sides: one per timeframe; now: ms. Returns { side, sec, exact } while aligned, else null. */
  update(sides, now, live = true) {
    const aligned = alignmentOf(sides);
    if (live) {
      // out of sight too long: whatever formed meanwhile was not seen forming
      if (this.seenAt == null || now - this.seenAt > this.gapMs) this.seenOff = { Bullish: false, Bearish: false };
      this.seenAt = now;
      if (aligned) {
        this.breakAt = null;
        if (aligned !== this.side) Object.assign(this, { side: aligned, since: now, exact: this.seenOff[aligned] });
      } else if (this.side) {
        if (!sides.some((x) => x && x !== this.side)) this.breakAt = null;
        else if (now - (this.breakAt ??= now) >= this.rearmMs) Object.assign(this, { side: null, since: null, breakAt: null });
      }
      for (const x of sides) {
        if (!x) continue;
        if (x !== 'Bullish') this.seenOff.Bullish = true;
        if (x !== 'Bearish') this.seenOff.Bearish = true;
      }
    }
    return aligned && aligned === this.side ? { side: aligned, sec: (now - this.since) / 1000, exact: this.exact } : null;
  }
}

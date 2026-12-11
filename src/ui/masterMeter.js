import { icon } from './icons.js';
import { masterBias } from '../engine/masterBias.js';
import { MeterState } from '../engine/meterState.js';
import { timeframe } from '../config.js';
import { SECTIONS } from './cards.js';
import { signed, usd, NA, velocityText, velocityTone, VELOCITY_FLAT, upDownPct } from './format.js';
import { flagOf, closeMargin, CLOSE_MARGIN, dollars, riskText, srOf, srPosition } from './pipModel.js';
import { POSITION_SECTIONS, GROUPS } from '../engine/consensus.js';
import { pathPoints, mitreOutline, rotateAbout, lowestIn } from './triangles.js';

export { velocityText, VELOCITY_FLAT };

/*
 * Market Master Meter: the panel at the top of each timeframe's dashboard.
 * All data comes from masterBias(); this file only draws it.
 * Under the gauge: the Close Estimate as Binance Up/Down ("DN 32% ▕bar▏ UP 68%", UP = the
 * candle closes above its open) with the change from the open and the normal move still to
 * come; beside the caution word, the market's regime (TREND / RANGE / EXPANSION).
 * Under the sections: the score of each group, position (VWAP, Structure, Price) and
 * participation (the other seven), so "price is up, nobody is pushing" is seen at once.
 * Under the red end of the arc: R = the score of the nearest resistance of this timeframe's
 * Levels list; under the green end: S = the nearest support (src/ui/levelView.js), in the
 * Levels list's strength colours, "—" when there is none on that side.
 * On the inside of the arc, a coloured triangle (the level triangle, srPosition): where the
 * price sits between that resistance and that support, the middle when it is halfway, toward
 * S (right) when it is nearer the support, toward R (left) when it is nearer the resistance;
 * hidden when a side has no level.
 * None of these moves the needle.
 */
const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
};
const set = (node, text) => { if (node.textContent !== text) node.textContent = text; };
const data = (node, key, value) => { if (node.dataset[key] !== value) node.dataset[key] = value; };
const finite = (x) => x != null && Number.isFinite(x);

/** Signed number that never prints "-0.0": rounds first, then checks the sign. */
const sgn = (x, d = 0, suffix = '') => {
  if (!finite(x)) return NA;
  const r = Number(x.toFixed(d));
  return signed(r === 0 ? 0 : r, d, suffix);
};
const SIDE_TONE = { Bullish: 'bull', Bearish: 'bear', Balanced: 'warn' };


// ---------- gauge geometry: score -100 (left) … 0 (top) … +100 (right) ----------
const CX = 100, CY = 100, R = 78;
const at = (score, r = R) => {
  const a = ((180 - ((score + 100) / 200) * 180) * Math.PI) / 180;
  return [CX + r * Math.cos(a), CY - r * Math.sin(a)];
};
const arc = (from, to) => {
  const [x1, y1] = at(from), [x2, y2] = at(to);
  return `M${x1.toFixed(2)} ${y1.toFixed(2)}A${R} ${R} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
};

/**
 * Static inline SVG (no user data inside): zones, ticks and the score in the hub. No other
 * numbers: the Close Estimate, the points split and the leaning weight move the small triangle
 * instead of being printed. The needle (weighted consensus), the small white triangle on the
 * arc (masterBias().pointer: the fast sections alone) and the coloured level triangle inside
 * the arc (srPosition: nearer the support or the resistance) turn with the --angle CSS variable.
 * The viewBox starts at the top of the arc so the gauge sits right under the title line.
 */
function gaugeSvg(T) {
  const zones = [[-100, -T, 'bear'], [-T, T, 'flat'], [T, 100, 'bull']]
    .map(([a, b, k]) => `<path class="mm-zone ${k}" d="${arc(a, b)}"/>`).join('');
  let ticks = '';
  for (let v = -100; v <= 100; v += 10) {
    const major = v % 50 === 0;
    const [x1, y1] = at(v, R - 11), [x2, y2] = at(v, R - (major ? 22 : 17));
    ticks += `<line class="mm-tick${major ? ' major' : ''}" x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}"/>`;
  }
  const score = `<text class="mm-score" x="100" y="100">${NA}</text><text class="mm-vel" x="116" y="104"></text>`;
  const hub = '<circle class="mm-hub" cx="100" cy="100" r="13"/>';
  const ghost = `<path class="mm-ghost" d="${GHOST}"/>`;
  const level = `<g class="mm-lv"><title></title><path class="mm-lv-tri" d="${LEVEL_TRI}"/></g>`;
  return `<svg viewBox="0 16 200 102" aria-hidden="true">${zones}${ticks}${level}${ghost}<path class="mm-needle" d="M100 30L95.5 100h9z"/>${hub}${score}${SR_SVG}</svg>`;
}

/**
 * The small white triangle on the rim (at score 0), pointing in: the fast sections. Its base
 * 3 outside the band (outer edge y 16), its tip across the band, 3 past its inner edge (y 28).
 */
export const GHOST = 'M100 31L94 13h12z';
/**
 * The cyan level triangle (at score 0): the white one mirrored across the band's middle line
 * (y 22, radius 78): its base 3 inside the band's inner edge, its tip across the band, 3 past
 * its outer edge. Same shape and size (18 long, 12 wide) and the same dark outline drawn on
 * top at the same width (styles.css), so the two look alike on either side of the arc and
 * differ only in colour. It stays on the arc at every angle; the white one is drawn over it
 * where they meet (both stay recognisable), and it lies outside the ticks (radius 67 and in).
 */
export const LEVEL_TRI = 'M100 13L94 31h12z';
/** Half the outline width of both triangles (stroke-width 1.2 in styles.css). */
export const TRI_HALF_STROKE = 0.6;

/*
 * Nearest resistance (R, under the red end) and support (S, under the green end): a label
 * outside and a score badge inside. Top at y 105, just under the arc ends, a little toward the
 * middle, clear of every tick and text. A triangle near an end (the cyan one at about ±90 and
 * beyond) reaches into a badge's corner: then the badge and its label step down exactly as far
 * as the triangle reaches, plus SR_CLEAR, and no further (badgeShifts); the bias text sits
 * between them (tests/masterMeter.test.js checks it at every angle).
 */
export const SR_BADGE = { w: 20, h: 10, y: 105, x: 21.5 };
/** Least gap between a badge (or its label) and a triangle above it. */
export const SR_CLEAR = 0.5;
/** What a badge group holds: its label (about 5 × 5) and its score box: x range and top. */
export const SR_PARTS = {
  resistance: [{ x0: SR_BADGE.x - 7, x1: SR_BADGE.x - 2, top: SR_BADGE.y + SR_BADGE.h / 2 - 2.5 }, { x0: SR_BADGE.x, x1: SR_BADGE.x + SR_BADGE.w, top: SR_BADGE.y }],
  support: [{ x0: 200 - SR_BADGE.x - SR_BADGE.w, x1: 200 - SR_BADGE.x, top: SR_BADGE.y }, { x0: 200 - SR_BADGE.x + 2, x1: 200 - SR_BADGE.x + 7, top: SR_BADGE.y + SR_BADGE.h / 2 - 2.5 }],
};
const WHITE_PTS = pathPoints(GHOST), LEVEL_PTS = pathPoints(LEVEL_TRI);

/** The triangle as drawn (outline included) at `deg` degrees: 'white' or 'level'. */
export function triangleAt(kind, deg) {
  return mitreOutline(rotateAbout(kind === 'white' ? WHITE_PTS : LEVEL_PTS, deg, 100, 100), TRI_HALF_STROKE);
}

/**
 * How far each badge group steps down (SVG units, 0 = its place) so that none of the shapes
 * (triangles as drawn: triangleAt) is on it: exactly as far as the lowest of them reaches
 * into the group's width, plus SR_CLEAR. { resistance, support }.
 */
export function badgeShifts(shapes) {
  const out = {};
  for (const [side, parts] of Object.entries(SR_PARTS)) {
    let dy = 0;
    for (const { x0, x1, top } of parts) dy = Math.max(dy, lowestIn(shapes.map((pts) => ({ pts })), x0, x1) + SR_CLEAR - top);
    out[side] = dy;
  }
  return out;
}

/** Angles (degrees) from a to b in steps of at most `step`, both ends included. */
const sweep = (a, b, step = 1) => {
  const n = Math.max(1, Math.ceil(Math.abs(b - a) / step));
  return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
};
const srGroup = (side, label, badgeX, labelX) => `<g class="mm-sr" data-side="${side}" data-key="none"><title></title>`
  + `<text class="mm-sr-k" x="${labelX}" y="${SR_BADGE.y + SR_BADGE.h / 2}">${label}</text>`
  + `<rect x="${badgeX}" y="${SR_BADGE.y}" width="${SR_BADGE.w}" height="${SR_BADGE.h}" rx="2.5"/>`
  + `<text class="mm-sr-v" x="${badgeX + SR_BADGE.w / 2}" y="${SR_BADGE.y + SR_BADGE.h / 2}">—</text></g>`;
const SR_SVG = srGroup('resistance', 'R', SR_BADGE.x, SR_BADGE.x - 4.5)
  + srGroup('support', 'S', 200 - SR_BADGE.x - SR_BADGE.w, 200 - SR_BADGE.x + 4.5);

const TITLE = Object.fromEntries(SECTIONS.map((x) => [x.id, x.title]));
/** The squares in two groups: where price is | who takes part (dashboard order inside each). */
const DOT_ORDER = [...POSITION_SECTIONS, ...SECTIONS.map((x) => x.id).filter((id) => !POSITION_SECTIONS.includes(id))];
const REGIME_TIP = {
  TREND: 'Trend: price keeps one direction (high consistency, few VWAP crosses). The side needs the usual score.',
  RANGE: 'Range: price swings around VWAP. The side needs a slightly larger score to be called.',
  EXPANSION: 'Expansion: volatility well above normal. Scores can flip quickly.',
};
const LEAN_TONE = { bull: 'bull', bear: 'bear', even: 'warn' };
const leanText = { bull: 'Bull', bear: 'Bear', even: 'Even' };

export class MasterMeter {
  /**
   * root: mount node from index.html (may be missing: then it only keeps the model).
   * tf: the timeframe this meter shows (weights and thresholds; default M15).
   * idPrefix: prefix of the section ids its links point to (one per dashboard).
   */
  constructor(root, { tf = null, idPrefix = '' } = {}) {
    this.tf = timeframe(tf);
    this.idPrefix = idPrefix;
    this.key = '';
    this.state = new MeterState(this.tf.id); // side and TURN? memory (engine, not this drawing)
    this.regime = null; // volatility state, for the short caution word (VOL↑)
    this.full = root ? this.#build(root) : null;
    this.model = masterBias(null, null, this.tf.id); // last model shown (the phone's floating window reads it)
    this.sr = srOf(null); // nearest resistance / support scores shown under the arc's ends
    this.level = null;    // the level triangle: srPosition() of those two levels at the price
    this.angles = [];     // the triangles' angles of the last paints ({ white, level }), for the badges
    this.#paint(this.model); // N/A until the first snapshot
  }

  /** Last side shown (the hysteresis memory of this.state). */
  get side() { return this.state.side; }

  /**
   * Redraws only when the model changed. levels: the nearest resistance and support of this
   * timeframe's Levels list at this snapshot ({ support, resistance }: LevelTracker or
   * nearestLevels, src/ui/levelView.js), for the scores under the arc's ends; level: the level
   * triangle's place (LevelTracker: held and smoothed), by default srPosition() of `levels`.
   */
  render(snapshot, levels = null, level = srPosition(levels, snapshot?.current)) {
    const model = this.state.update(snapshot);
    this.model = model;
    this.regime = snapshot?.volatility?.regime ?? null; // a change that matters also changes model.caution
    this.change = snapshot ? Math.round(snapshot.current - snapshot.open) : null;
    this.levels = levels;
    this.sr = srOf(levels);
    this.level = level ?? null;
    const key = JSON.stringify([model, this.change, levels, this.level && Math.round(this.level.net * 10)]);
    if (key === this.key) return;
    this.key = key;
    this.#paint(model);
  }

  // ---------- build ----------
  /**
   * Ten small squares, one per section, each a link to it: VWAP, Structure and Price (where
   * price is), a gap, then the seven that measure participation.
   */
  #cells(cls) {
    const box = el('div', cls);
    const cells = {};
    for (const id of DOT_ORDER) {
      if (id === DOT_ORDER[POSITION_SECTIONS.length]) box.append(el('span', 'mm-gap'));
      const cell = el('a', 'mm-dot');
      cell.href = `#${this.idPrefix}sec-${id}`;
      cell.dataset.tone = 'na';
      cell.title = `${TITLE[id]}: N/A`;
      box.append(cell);
      cells[id] = cell;
    }
    return { box, cells };
  }

  #build(root) {
    const r = {};
    const title = el('h2', 'mm-title');
    const titleIcon = el('span', 'mm-ico');
    titleIcon.innerHTML = icon('gauge');
    title.append(titleIcon, el('span', null, 'Market Master Meter'));

    const center = el('div', 'mm-center');
    r.gauge = el('div', 'mm-gauge');
    r.gauge.setAttribute('role', 'img');
    r.gauge.dataset.tone = 'na';
    r.gauge.dataset.ready = 'false';
    r.gauge.dataset.pointer = 'na';
    r.gauge.innerHTML = gaugeSvg(this.tf.meter.sideEnter); // static markup, built above
    r.needle = r.gauge.querySelector('.mm-needle');
    r.ghost = r.gauge.querySelector('.mm-ghost');
    r.score = r.gauge.querySelector('.mm-score');
    r.vel = r.gauge.querySelector('.mm-vel');
    r.sr = Object.fromEntries(['support', 'resistance'].map((side) => {
      const g = r.gauge.querySelector(`.mm-sr[data-side="${side}"]`);
      return [side, { g, value: g.querySelector('.mm-sr-v'), tip: g.querySelector('title') }];
    }));
    r.gauge.dataset.level = 'na';
    const lv = r.gauge.querySelector('.mm-lv');
    r.level = { tri: lv.querySelector('.mm-lv-tri'), tip: lv.querySelector('title') };
    const readout = el('div', 'mm-readout');
    r.bias = el('b', 'mm-bias', NA);
    readout.append(r.bias);
    // "7/10 · 80% agree", then a short caution word (TURN? / VOL↑ / EARLY) when there is one;
    // the full caution sentence is its tooltip. Before the meter is ready: the caution itself.
    r.agree = el('small', 'mm-agree');
    r.agreeText = el('span', null, '');
    r.flag = el('i', 'mm-flag', '');
    r.regime = el('i', 'mm-regime', '');
    r.agree.append(r.agreeText, r.flag, r.regime);
    r.gauge.append(readout, r.agree);
    // Close Estimate (Binance Up/Down) and the move still to come
    r.close = el('div', 'mm-close');
    const closeRow = el('div', 'mm-close-row');
    r.down = el('span', 'mm-dn', 'DN N/A');
    r.up = el('span', 'mm-up', 'UP N/A');
    const bar = el('span', 'mm-close-bar');
    r.downBar = el('i', 'r');
    r.upBar = el('i', 'g');
    bar.append(r.downBar, r.upBar);
    closeRow.append(r.down, bar, r.up);
    const sub = el('div', 'mm-close-sub');
    sub.append(el('span', null, 'Close Estimate (Up = close > open)'));
    r.closeRisk = el('span', null, '');
    sub.append(r.closeRisk);
    r.close.append(closeRow, sub);
    r.close.title = 'How past candles like this one closed: UP = above the open, DN = below (as Binance Up/Down settles). '
      + '"~" = from few similar candles. ±$ = a normal (1σ) move from now to the close.';
    center.append(r.gauge, r.close);

    const main = el('div', 'mm-main');
    main.append(center);

    // How the score is built: one row per section, in dashboard order
    const build = el('details', 'mm-build');
    const head = el('summary');
    r.coverage = el('span', 'mm-coverage', 'Coverage N/A');
    const dots = this.#cells('mm-dots');
    r.dots = dots.cells;
    head.append(el('span', 'mm-build-title', 'Sections'), dots.box, r.coverage);
    const list = el('ol', 'mm-rows');
    r.rows = {};
    for (const x of SECTIONS) {
      const li = el('li');
      li.dataset.tone = 'na';
      const name = el('a', 'mm-row-name', x.title);
      name.href = `#${this.idPrefix}sec-${x.id}`;
      const weight = el('span', 'mm-row-w', `${this.tf.meter.weights[x.id]}%`);
      weight.title = 'share of the meter weight';
      const bar = el('span', 'mm-row-bar');
      const fill = el('i');
      bar.append(fill);
      const bull = el('span', 'mm-row-share', NA);
      const pts = el('b', 'mm-row-pts', NA);
      li.append(name, weight, bar, bull, pts);
      list.append(li);
      r.rows[x.id] = { li, fill, bull, pts };
    }
    build.append(head, list);

    // the two groups' own scores (shown only: the needle is the whole)
    const groups = el('div', 'mm-groups');
    groups.title = 'Each group\'s score on its own: where price is (VWAP, Structure, Price) and who takes part (the other seven). '
      + 'Position up but participation flat or down = price moved without support. Not in the needle twice: it is the same score, split.';
    r.groups = {};
    for (const [key, label] of [['position', 'Position (VWAP · Structure · Price)'], ['participation', `Participation (${GROUPS.participation.length})`]]) {
      const item = el('span', null, label);
      const value = el('b', null, NA);
      value.dataset.tone = 'na';
      item.append(value);
      groups.append(item);
      r.groups[key] = value;
    }

    root.append(title, main, build, groups);
    return r;
  }

  // ---------- paint ----------
  /** "DN 32% ▕bar▏ UP 68%" and "+$33 · ±$310 to close". */
  #close(r, m) {
    const up = m.ready ? m.bull?.close : null, down = m.ready ? m.bear?.close : null;
    const ok = finite(up) && finite(down);
    const margin = ok ? closeMargin(Math.max(up, down), m.closeN) : null;
    const approx = margin != null && margin > CLOSE_MARGIN ? '~' : '';
    const shown = ok ? upDownPct(up) : null; // whole percentages adding to 100
    set(r.down, ok ? `DN ${approx}${shown.down}%` : 'DN N/A');
    set(r.up, ok ? `UP ${approx}${shown.up}%` : 'UP N/A');
    const lead = ok && shown.up !== shown.down ? (shown.up > shown.down ? 'up' : 'down') : 'none';
    data(r.close, 'lead', ok ? lead : 'na');
    data(r.close, 'rough', String(Boolean(approx)));
    const dw = `${ok ? (down / (up + down)) * 100 : 0}%`, uw = `${ok ? (up / (up + down)) * 100 : 0}%`;
    if (r.downBar.style.width !== dw) r.downBar.style.width = dw;
    if (r.upBar.style.width !== uw) r.upBar.style.width = uw;
    const risk = m.ready ? riskText(m.closeRange) : '';
    const change = finite(this.change) ? dollars(this.change) : '';
    set(r.closeRisk, [change, risk ? `${risk} to close` : ''].filter(Boolean).join(' · '));
  }

  /**
   * The nearest resistance / support badges under the arc's ends (category colour, score,
   * tooltip) and the level triangle between them (angle, tooltip; hidden without both levels).
   * The badges step down where a triangle reaches into their corner (badgeShifts): over the
   * whole turn the triangles may still be making (they glide for 0.5 s: from the angles of
   * the last two paints to the new one), and exactly that far once they rest.
   */
  #levels(r) {
    for (const side of ['support', 'resistance']) {
      const x = r.sr[side], z = this.sr[side], full = this.levels?.[side];
      set(x.value, z ? String(z.score) : '—');
      data(x.g, 'key', z?.key ?? 'none');
      const name = side === 'support' ? 'Nearest support' : 'Nearest resistance';
      set(x.tip, z ? `${name}: ${usd(full?.price, 0)}${full?.label ? ` · ${full.label}` : ''} · strength ${z.score}/100`
        : `${name}: none of 30+ in the Levels list`);
    }
    const p = this.level;
    data(r.gauge, 'level', p ? 'on' : 'na');
    const levelDeg = Number(angleOf(Boolean(p), p?.net).toFixed(1));
    r.level.tri.style.setProperty('--angle', `${levelDeg}deg`);
    set(r.level.tip, p ? levelText(p) : 'Level triangle: needs a support and a resistance in the Levels list');
    // the badges keep clear of both triangles, wherever they are or are still gliding
    const m = this.model;
    const now = { white: m?.pointer ? Number(angleOf(true, m.pointer.net).toFixed(1)) : null, level: p ? levelDeg : null };
    const shapes = [];
    for (const kind of ['white', 'level']) {
      const seen = [...this.angles.map((x) => x[kind]), now[kind]].filter((x) => x != null);
      if (now[kind] == null || !seen.length) continue;
      for (const deg of sweep(Math.min(...seen), Math.max(...seen))) shapes.push(triangleAt(kind, deg));
    }
    this.angles = [this.angles[this.angles.length - 1], now].filter(Boolean);
    const shift = badgeShifts(shapes);
    for (const side of ['support', 'resistance']) {
      const tr = `translate(0 ${shift[side].toFixed(2)})`;
      if (r.sr[side].g.getAttribute('transform') !== tr) r.sr[side].g.setAttribute('transform', tr);
    }
  }

  /** Needle, small triangle and their data attributes. */
  #gauge(node, needle, ghost, m) {
    needle.style.setProperty('--angle', `${angleOf(m.ready, m.net).toFixed(1)}deg`);
    data(node, 'pointer', m.pointer ? SIDE_TONE[m.pointer.side] ?? 'na' : 'na');
    ghost.style.setProperty('--angle', `${angleOf(Boolean(m.pointer), m.pointer?.net).toFixed(1)}deg`);
  }

  #dots(cells, m) {
    for (const r of m.rows) {
      const cell = cells[r.id];
      if (!cell) continue;
      data(cell, 'tone', LEAN_TONE[r.lean] ?? 'na');
      const label = `${TITLE[r.id]} (weight ${r.weight}%): ${finite(r.bull) ? `Bull ${Math.round(r.bull)}% · ${leanText[r.lean]}` : NA}`;
      if (cell.title !== label) cell.title = label;
    }
  }

  #paint(m) {
    const r = this.full;
    if (!r) return;
    const tone = SIDE_TONE[m.side] ?? 'na';

    // gauge text: only the score in the hub
    set(r.score, sgn(m.net));
    set(r.vel, velocityText(m.velocity));
    data(r.gauge, 'vel', velocityTone(m.velocity));

    data(r.gauge, 'tone', tone);
    data(r.gauge, 'ready', String(m.ready));
    this.#gauge(r.gauge, r.needle, r.ghost, m);
    set(r.bias, m.side ? m.side.toUpperCase() : NA);
    set(r.agreeText, m.ready ? agreeText(m) : m.caution);
    const flag = m.ready && m.caution ? flagOf(m, this.regime) : null;
    set(r.flag, flag?.text ?? '');
    const regime = m.ready ? m.regime ?? '' : '';
    set(r.regime, regime);
    data(r.regime, 'regime', regime || 'na');
    const regimeTip = REGIME_TIP[regime] ?? '';
    if (r.regime.title !== regimeTip) r.regime.title = regimeTip;
    this.#close(r, m);
    this.#levels(r);
    for (const [key, node] of Object.entries(r.groups)) {
      const g = m.groups?.[key];
      set(node, g && finite(g.net) ? sgn(g.net) : NA);
      data(node, 'tone', g ? SIDE_TONE[g.side] ?? 'na' : 'na');
    }
    if (r.agree.title !== m.caution) r.agree.title = m.caution;
    const speed = m.velocity ? `, ${sgn(Math.round(m.velocity.delta))} in the last ${m.velocity.windowSec} s` : '';
    const srText = `, nearest support strength ${this.sr.support?.score ?? 'none'}, nearest resistance strength ${this.sr.resistance?.score ?? 'none'}`
      + (this.level ? `, ${levelText(this.level)}` : '');
    const label = (m.ready ? `Market bias: ${m.side}, score ${sgn(m.net)}${speed}${pointerText(m.pointer)}` : 'Market bias: not available yet')
      + srText + (m.caution ? `. ${m.caution}` : '');
    if (r.gauge.getAttribute('aria-label') !== label) r.gauge.setAttribute('aria-label', label);

    this.#dots(r.dots, m);
    set(r.coverage, `Coverage ${m.coverage}%`);
    for (const row of m.rows) {
      const x = r.rows[row.id];
      if (!x) continue;
      data(x.li, 'tone', LEAN_TONE[row.lean] ?? 'na');
      set(x.bull, finite(row.bull) ? `Bull ${Math.round(row.bull)}%` : NA);
      set(x.pts, finite(row.points) ? sgn(row.points, 1) : NA);
      // diverging bar from the centre: right = bull, left = bear
      const d = finite(row.bull) ? (row.bull - 50) / 50 : 0;
      const left = `${(50 + Math.min(0, d) * 50).toFixed(1)}%`, width = `${(Math.abs(d) * 50).toFixed(1)}%`;
      if (x.fill.style.left !== left) x.fill.style.left = left;
      if (x.fill.style.width !== width) x.fill.style.width = width;
    }
  }
}

/**
 * The level triangle in words: "price $120 above the support, $360 below the resistance:
 * nearer the support" (srPosition()).
 */
export function levelText(p) {
  const side = p.toSupport < p.toResistance ? 'nearer the support' : p.toSupport > p.toResistance ? 'nearer the resistance' : 'halfway';
  return `price ${usd(p.toSupport, 0)} above the support, ${usd(p.toResistance, 0)} below the resistance: ${side}`;
}

/** ", triangle -10 (fast sections)" for the gauge's label; '' without one. */
export function pointerText(p) {
  if (!p) return '';
  return `, triangle ${sgn(p.net)} (fast sections)`;
}

/** "7/10 · 72% agree" when a side leads, "Bull 40% · Bear 35%" of the weight when Balanced. */
export function agreeText(m) {
  if (!m.ready || !m.lean) return '';
  if (m.agree) return `${m.agree.n}/${m.agree.total} · ${m.agree.weight}% agree`;
  return `Bull ${m.lean.bull}% · Bear ${m.lean.bear}%`;
}

/** Needle angle in degrees: -90 (score -100) … +90 (score +100); 0 without a score. */
function angleOf(ready, net) {
  return ready && finite(net) ? (Math.max(-100, Math.min(100, net)) / 100) * 90 : 0;
}

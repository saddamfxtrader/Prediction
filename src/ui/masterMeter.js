import { icon } from './icons.js';
import { masterBias } from '../engine/masterBias.js';
import { timeframe } from '../config.js';
import { SECTIONS } from './cards.js';
import { signed, NA, velocityText, velocityTone, VELOCITY_FLAT } from './format.js';
import { flagOf } from './pipModel.js';

export { velocityText, VELOCITY_FLAT };

/*
 * Market Master Meter: the panel at the top of each timeframe's dashboard.
 * All data comes from masterBias(); this file only draws it.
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
 * instead of being printed. The needle (weighted consensus) and the small triangle on the arc
 * (masterBias().pointer: fast sections + lean + Close Estimate) turn with the --angle CSS variable.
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
  const ghost = '<path class="mm-ghost" d="M100 31L94 13h12z"/>';
  return `<svg viewBox="0 16 200 102" aria-hidden="true">${zones}${ticks}${ghost}<path class="mm-needle" d="M100 30L95.5 100h9z"/>${hub}${score}</svg>`;
}

const TITLE = Object.fromEntries(SECTIONS.map((x) => [x.id, x.title]));
const LEAN_TONE = { bull: 'bull', bear: 'bear', even: 'warn' };
const leanText = { bull: 'Bull', bear: 'Bear', even: 'Even' };

export class MasterMeter {
  /**
   * root: mount node from index.html (may be missing: then it only keeps the model).
   * tf: the timeframe this meter shows (weights and thresholds; default H1).
   * idPrefix: prefix of the section ids its links point to (one per dashboard).
   */
  constructor(root, { tf = null, idPrefix = '' } = {}) {
    this.tf = timeframe(tf);
    this.idPrefix = idPrefix;
    this.key = '';
    this.side = null; // last side shown, for the hysteresis in masterBias()
    this.regime = null; // volatility state, for the short caution word (VOL↑)
    this.full = root ? this.#build(root) : null;
    this.model = masterBias(null, null, this.tf.id); // last model shown (the phone's floating window reads it)
    this.#paint(this.model); // N/A until the first snapshot
  }

  /** Redraws only when the model changed (same idea as the section briefs). */
  render(snapshot) {
    const model = masterBias(snapshot, this.side, this.tf.id);
    this.side = model.side;
    this.model = model;
    this.regime = snapshot?.volatility?.regime ?? null; // a change that matters also changes model.caution
    const key = JSON.stringify(model);
    if (key === this.key) return;
    this.key = key;
    this.#paint(model);
  }

  // ---------- build ----------
  /** Ten small squares, one per section in dashboard order (heaviest weight first), each a link to it. */
  #cells(cls) {
    const box = el('div', cls);
    const cells = {};
    for (const x of SECTIONS) {
      const cell = el('a', 'mm-dot');
      cell.href = `#${this.idPrefix}sec-${x.id}`;
      cell.dataset.tone = 'na';
      cell.title = `${x.title}: N/A`;
      box.append(cell);
      cells[x.id] = cell;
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
    const readout = el('div', 'mm-readout');
    r.bias = el('b', 'mm-bias', NA);
    readout.append(r.bias);
    // "7/10 · 80% agree", then a short caution word (TURN? / VOL↑ / EARLY) when there is one;
    // the full caution sentence is its tooltip. Before the meter is ready: the caution itself.
    r.agree = el('small', 'mm-agree');
    r.agreeText = el('span', null, '');
    r.flag = el('i', 'mm-flag', '');
    r.agree.append(r.agreeText, r.flag);
    r.gauge.append(readout, r.agree);
    center.append(r.gauge);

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

    root.append(title, main, build);
    return r;
  }

  // ---------- paint ----------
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
    if (r.agree.title !== m.caution) r.agree.title = m.caution;
    const speed = m.velocity ? `, ${sgn(Math.round(m.velocity.delta))} in the last ${m.velocity.windowSec} s` : '';
    const label = (m.ready ? `Market bias: ${m.side}, score ${sgn(m.net)}${speed}${pointerText(m.pointer)}` : 'Market bias: not available yet')
      + (m.caution ? `. ${m.caution}` : '');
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

/** ", triangle -63 (fast -3, lean -87, close estimate -98)" for the gauge's label; '' without one. */
export function pointerText(p) {
  if (!p) return '';
  const part = (x) => (finite(x) ? sgn(x) : NA);
  return `, triangle ${sgn(p.net)} (fast ${part(p.parts.fast)}, lean ${part(p.parts.lean)}, close estimate ${part(p.parts.close)})`;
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

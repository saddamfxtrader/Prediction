/*
 * Paints the mobile floating window (video Picture-in-Picture) on a 2D canvas.
 * Only canvas calls: no DOM, so tests can run it on a recording fake context.
 *
 * One decision, readable in 2–3 seconds (model: src/ui/pipModel.js):
 *   ┌───────────────────────────────────────────────┐
 *   │ LIVE 🔊         $91,234                 03:12 │  header
 *   │ ▕███████████▒▒▒▒▒▒▒▒▒▒▒▒▒░░░░░░░░▏ ENTRY 01:12│  progress; bright part = entry window
 *   │                    │ 63% UP                   │
 *   │        UP          │ edge +13 · need 50%      │  decision | probability
 *   │                    │ buy ≤ 58¢                │
 *   │ Open $91,200        +$34 · +0.6σ              │  strike and distance
 *   │ 15m ▲ +1.2σ   1h ▼ −0.4σ            model ✓   │  context
 *   └───────────────────────────────────────────────┘
 * A narrow (portrait or square) window stacks the probability under the decision.
 *
 * Layout rules kept from the earlier window (tested on the OPPO A6):
 * - Phones round the window's corners: everything stays inside a margin of r·(1 − 1/√2).
 * - Every text is measured and shrunk to its own box, so nothing overlaps or runs off.
 */
export const COLORS = {
  bull: '#22c58b', bear: '#ff5367', warn: '#f5b942', flat: '#f5b942', info: '#5b9dff', na: '#8a93a6',
  text: '#eef1f7', muted: '#aab2c3', bg: '#05070b', panel: '#0f141d', line: '#263042', ink: '#05070b',
};
const toneColor = (tone) => COLORS[tone] ?? COLORS.text;

/**
 * Assumed corner radius of a phone's floating window, in CSS px. Measured on an OPPO A6
 * (ColorOS 17): about 44 device px on a 513 px window at 2× = 22 CSS px; 28 leaves a margin.
 */
export const CORNER_CSS = 28;

/** Margin that keeps a rectangle clear of a rounded corner of radius r (plus 2 px). */
export function cornerPad(radius) {
  return Math.ceil(Math.max(0, radius) * (1 - Math.SQRT1_2)) + 2;
}

/** Below this width/height the probability goes under the decision instead of beside it. */
const STACK_ASPECT = 1.25;

/**
 * Rectangles of every part for a width × height picture with corner radius `radius`.
 * Shares of the content height: header .15, progress .08, main .47, strike .13, context .13
 * (+ gaps). Stacked: main .55 (decision .30 above probability .25), strike .11, context .11.
 */
export function pipLayout(width, height, radius = 0) {
  const pad = Math.max(cornerPad(radius), Math.round(Math.min(width, height) * 0.02));
  const gap = Math.max(3, Math.round(height * 0.012));
  const x = pad, W = width - 2 * pad, H = height - 2 * pad;
  const stacked = width / height < STACK_ASPECT;
  const shares = stacked ? [0.13, 0.07, 0.55, 0.11, 0.11] : [0.15, 0.08, 0.47, 0.13, 0.13];
  const usable = H - 4 * gap;
  let y = pad;
  const rows = shares.map((s) => { const r = { x, y, w: W, h: usable * s }; y += r.h + gap; return r; });
  const [head, bar, main, strike, context] = rows;
  let decision, prob;
  if (stacked) {
    const dh = main.h * 0.55;
    decision = { x, y: main.y, w: W, h: dh };
    prob = { x, y: main.y + dh, w: W, h: main.h - dh };
  } else {
    const dw = W * 0.5;
    decision = { x, y: main.y, w: dw, h: main.h };
    prob = { x: x + dw + gap, y: main.y, w: W - dw - gap, h: main.h };
  }
  return { width, height, pad, gap, stacked, head, bar, main, decision, prob, strike, context };
}

const font = (size, weight) => `${weight} ${Math.max(1, size).toFixed(1)}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;

function measure(c, str, size, weight) {
  c.font = font(size, weight);
  return c.measureText(str).width;
}

/** One line of text (middle baseline), shrunk (never cut) to maxW. Returns the width drawn. */
function text(c, str, x, y, size, { weight = 700, color = COLORS.text, align = 'left', maxW = Infinity } = {}) {
  if (!str) return 0;
  let s = size;
  let w = measure(c, str, s, weight);
  if (w > maxW && maxW > 0) {
    s = Math.floor(((size * maxW) / w) * 10) / 10;
    w = measure(c, str, s, weight);
  }
  c.fillStyle = color;
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.fillText(str, x, y);
  return Math.min(w, maxW);
}

function roundRect(c, x, y, w, h, r) {
  const k = Math.max(0, Math.min(r, w / 2, h / 2));
  c.beginPath();
  c.moveTo(x + k, y);
  c.arcTo(x + w, y, x + w, y + h, k);
  c.arcTo(x + w, y + h, x, y + h, k);
  c.arcTo(x, y + h, x, y, k);
  c.arcTo(x, y, x + w, y, k);
  c.closePath();
}

/** A small speaker: waves when the alert sound can play, a cross when it cannot. */
function speaker(c, x, y, s, on) {
  c.fillStyle = on ? COLORS.text : COLORS.na;
  c.beginPath();
  c.moveTo(x, y - 0.18 * s);
  c.lineTo(x + 0.22 * s, y - 0.18 * s);
  c.lineTo(x + 0.48 * s, y - 0.42 * s);
  c.lineTo(x + 0.48 * s, y + 0.42 * s);
  c.lineTo(x + 0.22 * s, y + 0.18 * s);
  c.lineTo(x, y + 0.18 * s);
  c.closePath();
  c.fill();
  c.lineWidth = Math.max(1, 0.09 * s);
  c.lineCap = 'round';
  c.strokeStyle = on ? COLORS.text : COLORS.bear;
  c.beginPath();
  if (on) {
    c.arc(x + 0.5 * s, y, 0.22 * s, -0.9, 0.9);
    c.moveTo(x + 0.5 * s + 0.4 * s * Math.cos(-0.9), y + 0.4 * s * Math.sin(-0.9));
    c.arc(x + 0.5 * s, y, 0.4 * s, -0.9, 0.9);
  } else {
    c.moveTo(x + 0.62 * s, y - 0.2 * s); c.lineTo(x + 0.95 * s, y + 0.2 * s);
    c.moveTo(x + 0.95 * s, y - 0.2 * s); c.lineTo(x + 0.62 * s, y + 0.2 * s);
  }
  c.stroke();
}

/** Header: state pill (+ speaker) · price · time left. */
function header(c, m, r, sound) {
  const y = r.y + r.h / 2, size = r.h * 0.62;
  // left: state pill
  const label = m.state.text;
  const pw = Math.min(r.w * 0.3, measure(c, label, size * 0.7, 900) + r.h * 0.6);
  roundRect(c, r.x, r.y + r.h * 0.12, pw, r.h * 0.76, r.h * 0.38);
  c.fillStyle = toneColor(m.state.tone);
  c.fill();
  text(c, label, r.x + pw / 2, y, size * 0.7, { weight: 900, color: COLORS.ink, align: 'center', maxW: pw - r.h * 0.3 });
  let left = r.x + pw + r.h * 0.2;
  if (sound) { speaker(c, left, y, r.h * 0.6, sound === 'on'); left += r.h * 0.75; }
  // right: countdown
  const tw = text(c, m.timer, r.x + r.w, y, size, { weight: 900, color: COLORS.text, align: 'right', maxW: r.w * 0.28 });
  // centre: price
  const room = r.x + r.w - tw - left - r.h * 0.3;
  text(c, m.price, left + room / 2, y, size * 0.9, { weight: 800, color: m.live ? COLORS.text : COLORS.na, align: 'center', maxW: Math.max(0, room) });
}

/** Candle progress with the entry window highlighted, and its label at the right. */
function progressBar(c, m, r) {
  const labelW = r.w * 0.3;
  const bw = r.w - labelW - r.h * 0.4, bh = r.h * 0.42, by = r.y + (r.h - bh) / 2;
  roundRect(c, r.x, by, bw, bh, bh / 2);
  c.fillStyle = COLORS.panel;
  c.fill();
  // entry window band
  c.fillStyle = m.entry.open ? 'rgba(34,197,139,0.28)' : 'rgba(138,147,166,0.18)';
  c.fillRect(r.x + bw * m.entryFrom, by, bw * Math.max(0, m.entryTo - m.entryFrom), bh);
  if (m.progress != null) {
    roundRect(c, r.x, by, Math.max(bh, bw * m.progress), bh, bh / 2);
    c.fillStyle = m.entry.open ? COLORS.text : COLORS.na;
    c.globalAlpha *= 0.85;
    c.fill();
    c.globalAlpha /= 0.85;
  }
  c.lineWidth = Math.max(1, bh * 0.08);
  c.strokeStyle = COLORS.line;
  roundRect(c, r.x, by, bw, bh, bh / 2);
  c.stroke();
  text(c, m.entry.text, r.x + r.w, r.y + r.h / 2, r.h * 0.6, { weight: 800, color: toneColor(m.entry.tone), align: 'right', maxW: labelW });
}

/** The decision box: a big word on a tinted panel. `flash` outlines it after a sound. */
function decisionBox(c, m, r, flash) {
  const tone = m.decision.tone;
  roundRect(c, r.x, r.y, r.w, r.h, Math.min(r.w, r.h) * 0.12);
  c.fillStyle = tone === 'bull' ? 'rgba(34,197,139,0.16)' : tone === 'bear' ? 'rgba(255,83,103,0.16)' : COLORS.panel;
  c.fill();
  c.lineWidth = Math.max(2, r.h * (flash ? 0.05 : 0.02));
  c.strokeStyle = flash ? COLORS.text : tone === 'na' ? COLORS.line : toneColor(tone);
  c.stroke();
  const word = m.decision.text;
  const arrow = word === 'UP' ? '▲ ' : word === 'DOWN' ? '▼ ' : '';
  const big = word === 'UP' || word === 'DOWN';
  text(c, arrow + word, r.x + r.w / 2, r.y + r.h * (m.reason ? 0.42 : 0.5), r.h * (big ? 0.52 : 0.3),
    { weight: 900, color: toneColor(tone), align: 'center', maxW: r.w * 0.9 });
  if (m.reason) text(c, m.reason, r.x + r.w / 2, r.y + r.h * 0.78, r.h * 0.14, { weight: 700, color: COLORS.muted, align: 'center', maxW: r.w * 0.9 });
}

/** Probability, edge and the most to pay. */
function probBox(c, m, r, stacked) {
  const align = stacked ? 'center' : 'left';
  const x = stacked ? r.x + r.w / 2 : r.x + r.h * 0.04;
  const lines = [
    [m.prob, 0.34, 900, toneColor(m.probTone)],
    [m.edge, 0.17, 700, COLORS.muted],
    [m.maxPrice, 0.2, 900, COLORS.text],
  ].filter(([s]) => s);
  const step = r.h / Math.max(3, lines.length);
  lines.forEach(([s, k, w, color], i) => {
    text(c, s, x, r.y + step * (i + 0.5), r.h * k, { weight: w, color, align, maxW: r.w * 0.96 });
  });
}

/** Strike and distance. */
function strikeRow(c, m, r) {
  const y = r.y + r.h / 2, size = r.h * 0.62;
  const w = text(c, m.strike, r.x, y, size, { weight: 700, color: COLORS.muted, maxW: r.w * 0.48 });
  text(c, m.diff, r.x + r.w, y, size, { weight: 900, color: toneColor(m.diffTone), align: 'right', maxW: r.w - w - r.h * 0.4 });
}

/** Bigger-timeframe context chips and the model tag. */
function contextRow(c, m, r) {
  const y = r.y + r.h / 2, size = r.h * 0.58;
  const tagW = text(c, m.model, r.x + r.w, y, size * 0.85, { weight: 700, color: m.model.includes('✓') ? COLORS.bull : COLORS.na, align: 'right', maxW: r.w * 0.24 });
  const room = r.w - tagW - r.h * 0.4;
  const each = room / m.context.length;
  m.context.forEach((ch, i) => {
    const x0 = r.x + i * each;
    const lw = text(c, ch.label, x0, y, size, { weight: 700, color: COLORS.muted, maxW: each * 0.3 });
    text(c, `${ch.arrow} ${ch.text}`, x0 + lw + r.h * 0.2, y, size, { weight: 900, color: toneColor(ch.tone), maxW: each - lw - r.h * 0.4 });
  });
}

/**
 * Paints the whole floating window. model: pipModel(). opts: width, height (picture px),
 * radius (window corner radius in picture px), sound ('on' | 'off' | null) and flash (the
 * alert just sounded). Returns the layout used.
 */
export function drawPip(c, model, { width, height, radius = 0, sound = null, flash = false } = {}) {
  const L = pipLayout(width, height, radius);
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = 1;
  c.fillStyle = COLORS.bg;
  c.fillRect(0, 0, width, height);
  header(c, model, L.head, sound);
  progressBar(c, model, L.bar);
  c.globalAlpha = model.live ? 1 : 0.6; // frozen data is dimmed (the header says why)
  decisionBox(c, model, L.decision, flash);
  probBox(c, model, L.prob, L.stacked);
  strikeRow(c, model, L.strike);
  contextRow(c, model, L.context);
  c.globalAlpha = 1;
  return L;
}

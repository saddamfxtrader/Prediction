#!/usr/bin/env node
/**
 * Applies the weights suggested by tools/measure-sections.mjs to src/config.js, with
 * guardrails, and writes a short summary for the pull request.
 *
 *   node tools/apply-weights.mjs <report.json> [<report.json> …] [--summary tools/weights-summary.md] [--dry]
 *
 * Run by .github/workflows/measure-weights.yml once a week; it can also be run by hand.
 * Guardrails (the reasons are in README.md, "Master Meter weights, measured"):
 *   - a report with fewer than MIN_CANDLES measured candles is skipped (too few to trust)
 *   - a section whose skill could not be measured keeps its weight; so does Liquidity
 *     (past order books are not available from REST)
 *   - noise guard: a section moves only when its skill was scored on at least MIN_TEST
 *     unseen candles AND has the same sign at every checkpoint (all better than z alone, or
 *     all worse). Mixed signs = the measure cannot tell it from noise: the weight stays.
 *     A section that helps never loses weight, one that hurts never gains.
 *   - one run moves a section's weight at most MAX_STEP (30%) of its current weight (±1 from
 *     rounding to whole numbers), so the
 *     needle never changes character from one week to the next; a real difference gets
 *     there over a few weeks, a one-week fluke does not
 *   - whole weights, at least MIN_WEIGHT, adding to exactly 100
 *   - H1 weights are written heaviest first: H1's order is the dashboard's section order
 */
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { TIMEFRAMES } from '../src/config.js';
import { SECTION_ORDER } from '../src/engine/sectionBias.js';

export const MAX_STEP = 0.3;
export const MIN_WEIGHT = 1;
export const MIN_CANDLES = { H8: 120, H4: 180, H1: 300, M15: 500 };
/** Unseen candles a section's skill must be scored on (the last 30% of the measured ones). */
export const MIN_TEST = 100;
const FIXED = ['liquidity'];

const finite = (x) => x != null && Number.isFinite(x);

/** Whole numbers adding to `total` (largest remainder), each at least `min`. */
export function wholeWeights(shares, total = 100, min = MIN_WEIGHT) {
  const ids = Object.keys(shares);
  const sum = ids.reduce((a, id) => a + shares[id], 0);
  const raw = Object.fromEntries(ids.map((id) => [id, (shares[id] / sum) * total]));
  const out = Object.fromEntries(ids.map((id) => [id, Math.max(min, Math.floor(raw[id]))]));
  let left = total - ids.reduce((a, id) => a + out[id], 0);
  const byRemainder = [...ids].sort((a, b) => (raw[b] - Math.floor(raw[b])) - (raw[a] - Math.floor(raw[a])));
  for (let k = 0; left > 0; k++, left--) out[byRemainder[k % ids.length]]++;
  // flooring to `min` can overshoot: take the extra from the heaviest
  for (; left < 0; left++) {
    const id = [...ids].sort((a, b) => out[b] - out[a])[0];
    out[id]--;
  }
  return out;
}

/**
 * New weights of one timeframe from its report.
 * Returns { tf, status: 'applied' | 'skipped', reason, current, suggested, next, rows }.
 */
export function plan(report, tfs = TIMEFRAMES) {
  const tf = tfs[report?.timeframe];
  if (!tf) return { tf: report?.timeframe ?? '?', status: 'skipped', reason: 'unknown timeframe' };
  const current = { ...tf.meter.weights };
  const min = MIN_CANDLES[tf.id] ?? 300;
  if (!(report.candles >= min)) {
    return { tf: tf.id, status: 'skipped', reason: `only ${report.candles ?? 0} candles measured (need ${min})`, current };
  }
  const suggested = report.suggestedWeights ?? {};
  // +1 / −1 when the skill has one sign at every checkpoint on enough unseen candles, else 0
  const sign = (id) => {
    const sk = Object.values(report.sections?.[id]?.skill ?? {});
    if (!sk.length || sk.some((x) => !x || !finite(x.gain) || !(x.n >= MIN_TEST))) return 0;
    if (sk.every((x) => x.gain > 0)) return 1;
    if (sk.every((x) => x.gain < 0)) return -1;
    return 0;
  };
  const why = (id) => {
    if (FIXED.includes(id)) return 'kept (not measurable)';
    if (!finite(report.sections?.[id]?.gain) || !finite(suggested[id])) return 'kept (no skill measure)';
    const sk = Object.values(report.sections?.[id]?.skill ?? {});
    if (sk.some((x) => !x || !(x.n >= MIN_TEST))) return `kept (fewer than ${MIN_TEST} unseen candles)`;
    if (!sign(id)) return 'kept (skill sign differs between checkpoints)';
    return sign(id) > 0 ? 'helps at every checkpoint' : 'hurts at every checkpoint';
  };
  const measured = (id) => !FIXED.includes(id) && finite(report.sections?.[id]?.gain) && finite(suggested[id]) && sign(id) !== 0;
  if (!SECTION_ORDER.some((id) => !FIXED.includes(id) && finite(report.sections?.[id]?.gain))) {
    return { tf: tf.id, status: 'skipped', reason: 'no section skill could be measured', current };
  }
  // step toward the suggestion: every section within MAX_STEP of its current weight, and
  // the free sections adding to what the fixed ones leave. Clamp, rescale, repeat until both
  // hold (rescaling alone could push a section past its limit).
  const fixedSum = FIXED.reduce((a, id) => a + current[id], 0);
  const room = 100 - fixedSum;
  const freeIds = SECTION_ORDER.filter((id) => !FIXED.includes(id));
  // a section that helps never loses weight, one that hurts never gains
  const lo = (id) => (sign(id) > 0 ? current[id] : current[id] * (1 - MAX_STEP));
  const hi = (id) => (sign(id) < 0 ? current[id] : current[id] * (1 + MAX_STEP));
  const unmeasured = freeIds.filter((id) => !measured(id));
  let free = Object.fromEntries(freeIds.map((id) => [id, measured(id) ? suggested[id] : current[id]]));
  for (let pass = 0; pass < 50; pass++) {
    for (const id of freeIds) free[id] = Math.min(hi(id), Math.max(lo(id), free[id]));
    // sections without a measure keep their weight; only measured ones are rescaled
    const keep = unmeasured.reduce((a, id) => a + current[id], 0);
    const live = freeIds.filter((id) => measured(id));
    const sum = live.reduce((a, id) => a + free[id], 0);
    if (!(sum > 0)) break;
    const k = (room - keep) / sum;
    if (Math.abs(k - 1) < 1e-9) break;
    for (const id of live) free[id] *= k;
    for (const id of unmeasured) free[id] = current[id];
  }
  const next = { ...wholeWeights(free, room), ...Object.fromEntries(FIXED.map((id) => [id, current[id]])) };
  const rows = SECTION_ORDER.map((id) => ({
    id, current: current[id], suggested: finite(suggested[id]) ? suggested[id] : null, next: next[id],
    gain: report.sections?.[id]?.gain ?? null, persistence: report.sections?.[id]?.persistence ?? null,
    note: why(id),
  }));
  const changed = SECTION_ORDER.some((id) => next[id] !== current[id]);
  return { tf: tf.id, status: changed ? 'applied' : 'skipped', reason: changed ? '' : 'no change', current, suggested, next, rows, report };
}

/** Weights as written in src/config.js; H1 heaviest first (ties keep the current order). */
export function formatWeights(w, tfId, order = SECTION_ORDER) {
  const ids = tfId === 'H1' ? [...order].sort((a, b) => w[b] - w[a] || order.indexOf(a) - order.indexOf(b)) : [...order];
  const parts = ids.map((id) => `${id}: ${w[id]}`);
  const half = Math.ceil(parts.length / 2);
  return `\n      ${parts.slice(0, half).join(', ')},\n      ${parts.slice(half).join(', ')},\n    `;
}

/** src/config.js with one timeframe's `meter: meter({ … }` weights replaced. */
export function rewriteConfig(text, tfId, weights) {
  const start = text.indexOf(`id: '${tfId}'`);
  if (start < 0) throw new Error(`${tfId} not found in config.js`);
  const open = text.indexOf('meter: meter({', start);
  const close = text.indexOf('}, {', open);
  if (open < 0 || close < 0) throw new Error(`${tfId}: meter weights not found in config.js`);
  const body = open + 'meter: meter({'.length;
  return text.slice(0, body) + formatWeights(weights, tfId) + text.slice(close);
}

const pct = (x, d = 4) => (finite(x) ? x.toFixed(d) : '—');

/** Markdown summary of all plans, for the pull request body. */
export function summary(plans) {
  const out = ['## Master Meter weights, measured', ''];
  out.push(`Guardrails: at most ${MAX_STEP * 100}% change per section per run, Liquidity kept, whole weights adding to 100.`, '');
  for (const p of plans) {
    const r = p.report;
    out.push(`### ${p.tf}: ${p.status === 'applied' ? 'updated' : `unchanged (${p.reason})`}`);
    if (r) out.push(`${r.candles} candles, ${r.days} days, a sample every ${r.stepSec}s.`);
    if (p.rows) {
      out.push('', '| Section | Now | Suggested | New | Skill gain | Persistence | |', '|---|---|---|---|---|---|---|');
      for (const x of p.rows) {
        out.push(`| ${x.id} | ${x.current} | ${finite(x.suggested) ? x.suggested : '—'} | **${x.next}** | ${pct(x.gain)} | ${pct(x.persistence, 2)} | ${x.note} |`);
      }
    }
    if (r?.compare?.meter) {
      out.push('', `Whole meter, skill gain over the Close Estimate's z: ${Object.entries(r.compare.meter).map(([m, v]) => `${m} ${pct(v?.gain)}`).join(', ')}`);
    }
    out.push('');
  }
  return out.join('\n');
}

async function main() {
  const args = process.argv.slice(2);
  const dry = args.includes('--dry');
  const si = args.indexOf('--summary');
  const summaryFile = si >= 0 ? args[si + 1] : 'tools/weights-summary.md';
  const files = args.filter((a, i) => !a.startsWith('--') && (si < 0 || i !== si + 1));
  if (!files.length) throw new Error('usage: node tools/apply-weights.mjs <report.json> … [--summary file] [--dry]');

  const plans = [];
  for (const f of files) plans.push(plan(JSON.parse(await readFile(f, 'utf8'))));
  plans.sort((a, b) => Object.keys(TIMEFRAMES).indexOf(a.tf) - Object.keys(TIMEFRAMES).indexOf(b.tf));

  let config = await readFile('src/config.js', 'utf8');
  for (const p of plans) if (p.status === 'applied') config = rewriteConfig(config, p.tf, p.next);
  const text = summary(plans);
  if (!dry) {
    await writeFile('src/config.js', config);
    await writeFile(summaryFile, `${text}\n`);
  }
  console.log(text);
  console.log(`\napplied: ${plans.filter((p) => p.status === 'applied').map((p) => p.tf).join(', ') || 'none'}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error(e.message); process.exit(1); });
}

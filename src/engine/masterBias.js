import { BIAS_FACTORS, sectionBias } from './sectionBias.js';
import { SIDE_THRESHOLD } from './strength.js';

/**
 * Data model of the Market Master Meter. Pure function, no DOM.
 *
 * It DESCRIBES the candle so far. It is not a probability.
 * - Score, side and needle = candleStrength() as is. Nothing is added to it,
 *   so no evidence is counted twice.
 * - Section cards, the close estimate and the five-item strip are shown beside the
 *   score as supporting evidence. They never feed into it.
 * - $, %, sigma and counts are never added or averaged together.
 * - No data = null (the UI shows N/A), never an invented 50/50.
 */
const finite = (x) => x != null && Number.isFinite(x);
const orNull = (x) => (finite(x) ? x : null);

/**
 * A section leans to a side only when its bull share is at least this far from 50.
 * This dead-zone is a display choice, not a statistical result.
 */
export const LEAN_BAND = 5;
const SECTION_IDS = Object.keys(BIAS_FACTORS);

/** 'bull' | 'bear' | 'even' for one sectionBias() result; null without data. */
export function sectionLean(bias) {
  if (!bias) return null;
  if (bias.bull >= 50 + LEAN_BAND) return 'bull';
  if (bias.bull <= 50 - LEAN_BAND) return 'bear';
  return 'even';
}

/** Descriptive label for how far the score is from zero (not a forecast). */
export function gradeOf(net) {
  if (!finite(net)) return null;
  const n = Math.abs(net);
  if (n < SIDE_THRESHOLD) return null; // Balanced has no grade
  return n >= 60 ? 'Strong' : n >= 35 ? 'Moderate' : 'Mild';
}

const emptyStrip = () => ({
  change: { diff: null, pct: null },
  range: { value: null, pct: null },
  trend: { side: null, net: null },
  momentum: { m60: null, blend: null },
  volume: { total: null, deltaPct: null, relative: null },
});

const emptySide = () => ({ strength: null, sections: null, close: null });

function emptyModel() {
  return {
    ready: false, side: null, net: null, grade: null, share: null,
    bear: emptySide(), bull: emptySide(),
    sections: { bull: 0, bear: 0, even: 0, total: 0 },
    sectionsTotal: 0, agree: null, neutral: null,
    lead: null, detail: '', caution: '',
    verdict: { lead: 'H1 ', word: null, tail: '' },
    strip: emptyStrip(),
  };
}

export function masterBias(s) {
  const st = s?.strength;
  if (!st) return emptyModel();

  const ready = finite(st.net) && st.side !== 'Insufficient data';
  const net = ready ? st.net : null;
  const side = ready ? st.side : null;

  // Sections: how many of the six lean each way (sections without data are skipped).
  const leans = SECTION_IDS.map((id) => sectionLean(sectionBias(id, s))).filter(Boolean);
  const count = (k) => leans.filter((x) => x === k).length;
  const sections = { bull: count('bull'), bear: count('bear'), even: count('even'), total: leans.length };

  // Header %: each side's share of the directional evidence in the score.
  let share = null;
  if (ready && finite(st.bull) && finite(st.bear) && st.bull + st.bear > 0) {
    const bull = Math.round((st.bull / (st.bull + st.bear)) * 100);
    share = { bull, bear: 100 - bull };
  }

  const p = s.probability?.ok ? s.probability : null;
  const sideOf = (key) => ({
    strength: ready ? orNull(st[key]) : null,
    sections: sections.total ? sections[key] : null,
    close: p ? orNull(key === 'bull' ? p.bull : p.bear) : null,
  });

  // Sections that agree with the master side (not shown when Balanced).
  const agreeKey = side === 'Bullish' ? 'bull' : side === 'Bearish' ? 'bear' : null;
  const agree = agreeKey && sections.total ? { n: sections[agreeKey], total: sections.total } : null;

  // Factor with the largest absolute contribution to the score.
  let lead = null;
  if (ready) {
    for (const part of st.parts ?? []) {
      if (part.value == null) continue;
      if (!lead || Math.abs(part.points) > Math.abs(lead.points)) lead = { label: part.label, points: part.points };
    }
    if (lead && Math.abs(lead.points) < 0.5) lead = null;
  }

  // Same reliability rules as the Candle Strength section.
  let caution = '';
  if (!ready) caution = 'Waiting for enough data.';
  else if (s.volatility?.regime === 'Expanding') caution = 'Volatility is expanding: scores can flip quickly.';
  else if (s.elapsedSec < 600) caution = 'Early in the candle: low reliability.';

  const grade = gradeOf(net);
  const detail = [grade ? `${grade} signal` : null, agree ? `${agree.n} of ${agree.total} sections agree` : null]
    .filter(Boolean).join(' · ');

  let verdict = { lead: 'H1 ', word: null, tail: '' };
  if (ready) {
    verdict = side === 'Balanced'
      ? { lead: 'H1 ', word: 'Balanced', tail: ': no side in control' }
      : { lead: 'H1 in ', word: side, tail: ' Control' };
  }

  // Five-item strip: each value keeps its own unit. Nothing is shown before the first bar.
  const live = s.elapsedSec > 0;
  const strip = emptyStrip();
  if (live) {
    strip.change = { diff: orNull(s.current - s.open), pct: orNull(s.percent?.change) };
    strip.range = { value: orNull(s.high - s.low), pct: orNull(s.percent?.range) };
    strip.volume = {
      total: orNull(s.volume?.total), deltaPct: orNull(s.volume?.deltaPct), relative: orNull(s.volume?.relative),
    };
  }
  strip.trend = { side, net };
  strip.momentum = { m60: orNull(s.momentum?.m60), blend: orNull(s.momentum?.blend) };

  return {
    ready, side, net, grade, share,
    bear: sideOf('bear'), bull: sideOf('bull'),
    sections, sectionsTotal: sections.total, agree,
    neutral: p ? orNull(p.neutral) : null,
    lead, detail, caution, verdict, strip,
  };
}

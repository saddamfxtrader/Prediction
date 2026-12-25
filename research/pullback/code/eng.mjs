/* The trial: today's evidence (src/, unchanged) with a second look for the main trend's side. Rules in RULE; nothing of src/ is changed. */
import { MARKET, marketEvidence, marketPercents } from '/home/user/Prediction/src/analyzers/marketScore.js';
/** The main trend, as DIP has it: H1's EMA 9 over its EMA 21, M15's Main not against it, the trend card not against it. 0: none. */
export function mainSide(f, card) { const s = Math.sign(f.hour ?? 0); return s && f.trend.M15 && f.trend.M15.main.side !== -s && card.side !== -s ? s : 0; }
const share = (f) => { const { by } = f.slots ?? {}; if (!by) return null; return (tf, side) => by[tf]?.[side > 0 ? 0 : 1] ?? 0; };
/** How much of an against-the-trend word is a pullback's (0 – 1), by the row it is from. */
export function trendScore(f, card, R) {
  const G = mainSide(f, card), ev = marketEvidence(f); if (!G) return { ...marketPercents(ev), main: 0, back: 0 };
  let back = 0;
  // the turn: what makes it more than a pullback
  const last = (tf) => (f.breaks[tf] ?? []).reduce((a, b) => (!a || b.age < a.age ? b : a), null), ext = (tf) => (f.breaks[tf] ?? []).find((x) => x.scope === 'E');
  const turn = R.turn(f, G, { last, ext }), keep = turn ? R.kept ?? 1 : 0; // keep: the part of the against that still counts for the other side
  for (const x of ev) {
    if (x.state !== 'READY' || !x.d) continue;
    const tf = /M(1|5|15)$/.exec(x.name)?.[0], against = Math.sign(x.d) === -G; if (!against) { if (R.late && f.dip?.kind === 'chase' && f.dip.side === G && !['TREND', 'MOMENTUM'].includes(x.family)) x.r *= R.late; continue; }
    let p = R.back[tf] ?? R.back[x.name] ?? R.back[x.family] ?? 0; // the part that is the pullback's
    if (x.name === 'Structure Score' && R.split) { const s = share(f), low = s('M1', -G) + s('M5', -G), all = low + s('M15', -G); p = all ? low / all : 0; }
    p *= 1 - keep; const m = MARKET.family[x.family] * x.share * x.u; back += m * x.r * Math.abs(x.d) * p; x.r *= 1 - p;
  }
  const s = marketPercents(ev); return { ...s, main: G, back: s.D ? (100 * MARKET.eta * back) / s.D : 0, turn: Boolean(turn) };
}

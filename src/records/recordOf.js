import { SECTION_ORDER } from '../engine/sectionBias.js';
import { sessionState } from '../session/tradingSessions.js';
import { APP_VERSION, APP_COMMIT, FILE_SCHEMA_VERSION } from '../core/version.js';
import { SIGNAL } from '../config.js';
import { SIGNAL_FIELDS, CANDLE_FIELDS, CONDITIONS, CATEGORIES, MOMENTS, shaped, setPath } from './schema.js';
import { eiCode, familyCode } from '../engine/agreement.js';
import { LAYERS } from '../engine/m5Signal.js';

/**
 * Records built to the schema (src/records/schema.js): pure functions of what the signal
 * runtime (src/signal/signalFeed.js) saw. A "moment" is one look at the market during the
 * running (decision) M5 candle:
 *   { t, off (its seconds), price, open (its open), sigma, m5, m15, m1 (meter models), snap
 *     (M5 snapshot), atr, sr: { support, resistance } ({ price, score } each), level (cyan
 *     triangle −100…+100), rule (evaluateSignal result: about the NEXT candle; its
 *     `agreement`: agreementOf() of src/engine/agreement.js) }
 */

const finite = (x) => typeof x === 'number' && Number.isFinite(x);
const r = (x, d = 2) => (finite(x) ? Math.round(x * 10 ** d) / 10 ** d : null);
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const M5_MS = 300_000;

const pad = (n) => String(n).padStart(2, '0');
/** "HH:MM" of t in the device's time zone. */
export const candleLabel = (t) => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
/** ISO 8601 in the device's local time with its offset, e.g. 2026-12-10T20:35:25+06:00. */
export function localIso(t) {
  const d = new Date(t);
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? '+' : '-', a = Math.abs(off);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}${sign}${pad(Math.floor(a / 60))}:${pad(a % 60)}`;
}
export const timeZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone ?? null; } catch { return null; } };

/** Up / Down / tie of a candle (close equal to the open = tie; the project counts it as Down). */
export const colorOf = (open, close) => (!finite(open) || !finite(close) ? null : close > open ? 'Up' : close < open ? 'Down' : 'tie');

/** for / against / tie, and won (a tie = Down), of a signal's direction. */
export function outcomeOf(direction, open, close) {
  const c = colorOf(open, close);
  if (!c || !direction) return { outcome: null, won: null };
  if (c === 'tie') return { outcome: 'tie', won: direction === 'Down' };
  return { outcome: c === direction ? 'for' : 'against', won: c === direction };
}

/** The result in σ of the whole candle: ln(close / open) ÷ (σ × √5). */
export const resultSigma = (open, close, sigma) => (finite(open) && finite(close) && finite(sigma) && sigma > 0 && open > 0 && close > 0
  ? Math.log(close / open) / (sigma * Math.sqrt(5)) : null);

/**
 * The four result groups by σ of the candle, signed toward the signal: ≥ +0.5σ "veryFor",
 * above 0 "slightlyFor", above −0.5σ "slightlyAgainst", else "notAtAll". A tie (0) follows
 * the project rule: for a Down signal "slightlyFor", for an Up signal "slightlyAgainst".
 */
export function categoryOf(direction, open, close, sigma) {
  const s = resultSigma(open, close, sigma);
  if (s == null || !direction) return null;
  const v = direction === 'Up' ? s : -s;
  if (v === 0) return direction === 'Down' ? 'slightlyFor' : 'slightlyAgainst';
  return v >= 0.5 ? 'veryFor' : v > 0 ? 'slightlyFor' : v > -0.5 ? 'slightlyAgainst' : 'notAtAll';
}

/** Time, session and volatility of a candle (the same keys in signal and candle records). */
function timeValues(openTime, sigma, price, atr, snap, regime) {
  const d = new Date(openTime);
  const ses = sessionState(openTime + M5_MS / 2);
  return {
    id: openTime,
    candle: candleLabel(openTime),
    candleOpenUtc: d.toISOString(),
    weekdayUtc: WEEKDAYS[d.getUTCDay()],
    hourUtc: d.getUTCHours(),
    session: ses?.info?.name ?? null,
    sessionId: ses?.info?.id ?? null,
    'volatility.sigma1mPct': r(finite(sigma) ? sigma * 100 : null, 4),
    'volatility.sigma1mUsd': r(finite(sigma) && finite(price) ? sigma * price : null),
    'volatility.atrUsd': r(atr),
    'volatility.state': snap?.volatility?.regime ?? null,
    regime: regime ?? null,
  };
}

const techValues = (live, extra = {}) => ({
  'tech.appVersion': APP_VERSION, 'tech.commit': APP_COMMIT, 'tech.ruleVersion': SIGNAL.ruleVersion,
  'tech.schemaVersion': FILE_SCHEMA_VERSION, 'tech.live': !!live, ...extra,
});

/**
 * The reading of every component at one moment under `p`: the side, the weighted share on it,
 * the strength, the counts, one letter per component (`code`, in the order of the Export's
 * file.components: U Up, D Down, B Balanced, N N/A, O no event, x not counted), of each
 * caution, of each E/I structure (file.ei) and of each family's vote (file.families), and the
 * recent flow of M5 (the rule's recent layer).
 */
export function agreeValues(p, a) {
  return {
    [`${p}.side`]: a?.side ?? null,
    [`${p}.pct`]: a?.pct ?? null,
    [`${p}.strength`]: a?.strength ?? null,
    [`${p}.total`]: a?.counts?.total ?? null,
    [`${p}.up`]: a?.counts?.up ?? null,
    [`${p}.down`]: a?.counts?.down ?? null,
    [`${p}.balanced`]: a?.counts?.balanced ?? null,
    [`${p}.na`]: a?.counts?.na ?? null,
    [`${p}.none`]: a?.counts?.none ?? null,
    [`${p}.cautions`]: a?.counts?.gates ?? null,
    [`${p}.code`]: a?.code ?? null,
    [`${p}.cautionCode`]: a?.gateCode ?? null,
    [`${p}.eiCode`]: eiCode(a),
    [`${p}.familyCode`]: familyCode(a),
    [`${p}.recentNet`]: a?.recent?.[SIGNAL.recent.tf]?.net ?? null,
  };
}

/** The rule's layers at a look: how many passed, the names of those that did not, and the families against. */
export function layerValues(p, rule) {
  const failed = rule ? LAYERS.filter((n) => !rule.conditions?.find((c) => c.name === n)?.ok) : null;
  return {
    [`${p}.trend`]: rule ? (rule.trend === 1 ? 'Up' : rule.trend === -1 ? 'Down' : null) : null,
    [`${p}.layers`]: failed ? LAYERS.length - failed.length : null,
    [`${p}.failed`]: failed ? failed.join(',') : null,
    [`${p}.familiesAgainst`]: rule ? (rule.familiesAgainst ?? []).join(',') : null,
  };
}

const trendOf = (t) => (t === 'up' || t === 'Uptrend' || t === 1 ? 'up' : t === 'down' || t === 'Downtrend' || t === -1 ? 'down' : null);
const dirOf = (x) => (x == null ? null : finite(x) ? Math.sign(x) : x === 'up' || x === 'bull' ? 1 : x === 'down' || x === 'bear' ? -1 : null);

/** The strategies at one moment, under `p` (atSignal / atClose). */
export function strategyValues(p, m) {
  const v = {};
  const m5 = m?.m5 ?? null;
  const rows = new Map((m5?.rows ?? []).map((x) => [x.id, x]));
  for (const id of SECTION_ORDER) v[`${p}.sections.${id}`] = r(rows.get(id)?.bull, 1);
  v[`${p}.score`] = r(m5?.ready ? m5.net : null);
  v[`${p}.side`] = m5?.side ?? null;
  v[`${p}.velocity`] = r(m5?.velocity?.delta);
  v[`${p}.velocityWindowSec`] = m5?.velocity?.windowSec ?? null;
  v[`${p}.agreePct`] = r(m5?.agree?.weight, 1);
  v[`${p}.agreeN`] = m5?.agree?.n ?? null;
  v[`${p}.sectionsTotal`] = m5?.sectionsTotal ?? null;
  const st = m?.snap?.structure ?? {};
  for (const k of ['internal', 'external']) {
    v[`${p}.smc.${k}.trend`] = trendOf(st[k]?.trend);
    v[`${p}.smc.${k}.bos`] = dirOf(st[k]?.bos?.dir ?? st[k]?.bos);
    v[`${p}.smc.${k}.choch`] = dirOf(st[k]?.choch?.dir ?? st[k]?.choch);
  }
  for (const k of ['resistance', 'support']) {
    const lv = m?.sr?.[k];
    v[`${p}.sr.${k}.distUsd`] = r(lv && finite(m?.price) ? lv.price - m.price : null);
    v[`${p}.sr.${k}.score`] = lv?.score ?? null;
  }
  v[`${p}.triangles.white`] = r(m5?.pointer?.net);
  v[`${p}.triangles.cyan`] = r(m?.level);
  v[`${p}.closeEstimate.up`] = r(m5?.bull?.close, 4);
  v[`${p}.closeEstimate.n`] = m5?.closeN ?? null;
  v[`${p}.cautions.turn`] = m5 ? !!m5.turning : null;
  v[`${p}.cautions.conflict`] = m5 ? !!m5.conflict : null;
  v[`${p}.cautions.volUp`] = m5 ? !!m5.volUp : null;
  v[`${p}.cautions.early`] = m5 ? !!m5.early : null;
  for (const k of ['m1', 'm15']) {
    const x = m?.[k];
    v[`${p}.${k}.side`] = x?.side ?? null;
    v[`${p}.${k}.score`] = r(x?.ready ? x.net : null);
    v[`${p}.${k}.fast`] = r(x?.pointer?.net);
    v[`${p}.${k}.up`] = r(x?.bull?.close, 4);
  }
  return { ...v, ...agreeValues(`${p}.agree`, m?.rule?.agreement) };
}

/**
 * A new signal record (its result still null), keyed by its target: the candle whose close
 * it tells (openTime), opening after the running candle of the moment m it fired in.
 * info: { live, ranIn, dataGap, missingSeconds, notLiveSec, tab }.
 */
export function signalRecord(openTime, m, info = {}) {
  const rule = m.rule;
  const v = {
    ...timeValues(openTime, m.sigma, m.price, m.atr, m.snap, m.m5?.regime),
    signalAtUtc: new Date(m.t).toISOString(),
    signalAtLocal: localIso(m.t),
    timeZone: timeZone(),
    utcOffsetMin: -new Date(m.t).getTimezoneOffset(),
    second: m.off,
    leadSec: Math.round((openTime - m.t) / 1000),
    direction: rule.side,
    strength: rule.strength ?? null,
    price: m.price,
    open: null, // the target opens later: written with the result
    'running.open': m.open,
    'running.moveUsd': r(finite(m.price) && finite(m.open) ? m.price - m.open : null),
    'running.moveSigma': r(finite(m.sigma) && m.sigma > 0 && m.price > 0 && m.open > 0 ? Math.log(m.price / m.open) / (m.sigma * Math.sqrt(5)) : null, 4),
    fairUp: 0.5,
    fairSide: 0.5,
    'hour.count': rule.count ?? null,
    ...strategyValues('atSignal', m),
    atCloseNote: 'শুধু ব্যর্থ সিগনালে (Live ক্যান্ডেল বন্ধে) atClose-এ মান থাকে',
    ...techValues(info.live, {
      'tech.ranIn': info.ranIn ?? null, 'tech.dataGap': !!info.dataGap,
      'tech.missingSeconds': info.missingSeconds ?? 0, 'tech.notLiveSec': info.notLiveSec ?? null, 'tech.tab': info.tab ?? null,
      // written a moment later by the tab that plays it (src/signal/signalFeed.js)
      'tech.sound.played': null, 'tech.sound.muted': null, 'tech.sound.locked': null, 'tech.sound.where': null,
    }),
  };
  for (const c of CONDITIONS) {
    const x = rule.conditions.find((y) => y.name === c);
    v[`rule.conditions.${c}.value`] = r(x?.value, 4);
    v[`rule.conditions.${c}.threshold`] = r(x?.threshold, 4);
    v[`rule.conditions.${c}.margin`] = r(x?.margin, 4);
    v[`rule.conditions.${c}.ok`] = x ? x.ok : null;
  }
  return shaped(SIGNAL_FIELDS, v);
}

/**
 * The signal's result, once its target candle closed. res: { open, close (the target's),
 * source ('live' | 'filledLater'), favorable, adverse (USD from the target's open; null when
 * not measured), atClose (a moment at the close, only for a live failed signal) }. Returns a
 * new record.
 */
export function finishSignal(rec, res) {
  const out = structuredClone(rec);
  const open = finite(res.open) ? res.open : rec.open;
  const sigma = finite(rec.volatility?.sigma1mPct) ? rec.volatility.sigma1mPct / 100 : null;
  const { outcome, won } = outcomeOf(rec.direction, open, res.close);
  const cat = categoryOf(rec.direction, open, res.close, sigma);
  const set = (k, x) => setPath(out, k, x);
  set('open', open ?? null);
  set('result.close', res.close);
  set('result.usd', r(finite(open) ? res.close - open : null));
  set('result.sigma', r(resultSigma(open, res.close, sigma), 4));
  set('result.afterSignalUsd', r(res.close - rec.price));
  set('result.maxFavorableUsd', r(res.favorable));
  set('result.maxAdverseUsd', r(res.adverse));
  set('result.outcome', outcome);
  set('result.won', won);
  set('result.category', cat);
  set('result.categoryBn', cat ? CATEGORIES[cat] : null);
  set('result.source', res.source);
  set('result.closedAtUtc', new Date(rec.id + M5_MS).toISOString());
  if (won === false && res.atClose) for (const [k, x] of Object.entries(strategyValues('atClose', res.atClose))) set(k, x);
  return out;
}

/**
 * The small record of a candle without a signal. c: { openTime, ohlc: { open, high, low,
 * close }, sigma, atr, snap, regime, moments: { 210: moment, … } (looks of the candle before,
 * the decision candle, at its seconds MOMENTS), closest (the look of that candle's window,
 * Live, nearest a signal: the most layers passed, then the fewest components off the side), decided (the rule decided about this
 * candle live and gave no signal), coveragePct, live, source }.
 */
export function candleRecord(c) {
  const v = {
    ...timeValues(c.openTime, c.sigma, c.ohlc?.close, c.atr, c.snap, c.regime),
    'ohlc.open': c.ohlc?.open ?? null, 'ohlc.high': c.ohlc?.high ?? null, 'ohlc.low': c.ohlc?.low ?? null, 'ohlc.close': c.ohlc?.close ?? null,
    'result.usd': r(c.ohlc ? c.ohlc.close - c.ohlc.open : null),
    'result.sigma': r(resultSigma(c.ohlc?.open, c.ohlc?.close, c.sigma), 4),
    'result.direction': colorOf(c.ohlc?.open, c.ohlc?.close),
    'result.source': c.ohlc ? (c.source ?? 'live') : null, // null: the close is asked later
    decided: !!c.decided,
    coveragePct: r(c.coveragePct, 1),
    ...techValues(c.live),
  };
  for (const s of MOMENTS) {
    const m = c.moments?.[s];
    const a = m?.rule?.agreement ?? null;
    v[`moments.s${s}.runningMoveUsd`] = r(m ? m.price - m.open : null);
    v[`moments.s${s}.agreeSide`] = a?.side ?? null;
    v[`moments.s${s}.agreePct`] = a?.pct ?? null;
    v[`moments.s${s}.offSide`] = a ? a.against.length + a.balanced.length + a.missing.length : null;
    v[`moments.s${s}.cautions`] = a ? a.gatesOn.length : null;
    v[`moments.s${s}.layers`] = m?.rule ? Math.round((m.rule.progress ?? 0) * LAYERS.length) : null;
    v[`moments.s${s}.score`] = r(m?.m5?.ready ? m.m5.net : null);
    v[`moments.s${s}.m1Side`] = m?.m1?.side ?? null;
    v[`moments.s${s}.m15Side`] = m?.m15?.side ?? null;
  }
  const near = c.closest ?? null;
  v['closest.second'] = near?.off ?? null;
  Object.assign(v, layerValues('closest', near?.rule ?? null));
  Object.assign(v, agreeValues('closest', near?.rule?.agreement ?? null));
  return shaped(CANDLE_FIELDS, v);
}

/**
 * A candle record whose close the app did not see, completed from the exchange's 5m kline
 * bar { o, h, l, c } ("filledLater"). Returns a new record.
 */
export function fillCandle(rec, bar) {
  const out = structuredClone(rec);
  const sigma = finite(rec.volatility?.sigma1mPct) ? rec.volatility.sigma1mPct / 100 : null;
  const set = (k, x) => setPath(out, k, x);
  set('ohlc.open', bar.o); set('ohlc.high', bar.h); set('ohlc.low', bar.l); set('ohlc.close', bar.c);
  set('result.usd', r(bar.c - bar.o));
  set('result.sigma', r(resultSigma(bar.o, bar.c, sigma), 4));
  set('result.direction', colorOf(bar.o, bar.c));
  set('result.source', 'filledLater');
  return out;
}

import { CONFIG } from '../config.js';
import { parseKline } from '../core/utils.js';
import { diag } from '../core/diag.js';

/** One request may take this long before the next host is tried. */
export const REST_TIMEOUT_MS = 12_000;

/** AbortSignal.timeout(), with a fallback for older phone browsers (Safari < 16). */
const timeoutSignal = (ms) => {
  if (typeof AbortSignal.timeout === 'function') return AbortSignal.timeout(ms);
  const ctrl = new AbortController();
  setTimeout(() => ctrl.abort(), ms);
  return ctrl.signal;
};

let hostIndex = 0;

async function getJson(path) {
  let lastError;
  for (let i = 0; i < CONFIG.restHosts.length; i++) {
    const host = CONFIG.restHosts[(hostIndex + i) % CONFIG.restHosts.length];
    try {
      const res = await fetch(host + path, { signal: timeoutSignal(REST_TIMEOUT_MS), cache: 'no-store' });
      if (res.status === 429 || res.status === 418) {
        const err = new Error('Rate limited by exchange');
        err.rateLimited = true;
        diag.log('error', `rate limited (${res.status}) on ${path.split('?')[0]}`);
        throw err;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = await res.json();
      hostIndex = (hostIndex + i) % CONFIG.restHosts.length;
      return body;
    } catch (e) {
      lastError = e;
      if (!e.rateLimited) diag.log('warn', `${host.replace(/^https:\/\//, '')}${path.split('?')[0]}: ${e.message}`);
      if (e.rateLimited) break; // never hammer another host after a rate limit
    }
  }
  throw lastError;
}

export const serverTime = async () => (await getJson('/api/v3/time')).serverTime;

export async function klines(interval, { startTime, endTime, limit = 1000 } = {}) {
  let q = `/api/v3/klines?symbol=${CONFIG.symbol}&interval=${interval}&limit=${limit}`;
  if (startTime != null) q += `&startTime=${startTime}`;
  if (endTime != null) q += `&endTime=${endTime}`;
  return (await getJson(q)).map(parseKline);
}

/** Every kline with openTime in [from, to). Paginates. */
export async function klineRange(interval, stepMs, from, to) {
  const out = [];
  let cursor = from;
  while (cursor < to) {
    const batch = await klines(interval, { startTime: cursor, endTime: to - 1, limit: 1000 });
    if (!batch.length) break;
    out.push(...batch);
    cursor = batch[batch.length - 1].t + stepMs;
  }
  return out;
}

/** Aggregated trades with startTime <= T <= endTime, oldest first (at most 1000). */
export async function aggTrades(startTime, endTime, limit = 1000) {
  return getJson(`/api/v3/aggTrades?symbol=${CONFIG.symbol}&startTime=${startTime}&endTime=${endTime}&limit=${limit}`);
}

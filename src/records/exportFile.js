import { APP_VERSION, APP_COMMIT, FILE_SCHEMA_VERSION } from '../core/version.js';
import { SIGNAL } from '../config.js';
import { SCHEMA, FILE_FIELDS, shaped } from './schema.js';
import { fillInstructions, INSTRUCTIONS_VERSION } from './instructions.js';
import { summarize, mergeUptime, sinceReset } from './summary.js';
import { localIso } from './recordOf.js';
import { componentsOf, EI_IDS, FAMILY_IDS } from '../engine/agreement.js';

/**
 * The Export file (README "Export"): one UTF-8 Markdown file, in this order:
 *   1. the instructions for an AI (src/records/instructions.js), their "[..]" filled in, and
 *      the value list made from the schema (name, meaning, unit of every value)
 *   2. the summary, 3. the uptime list, 4. the signal records, 5. the records of candles
 *      without a signal: each a ```json block, so any JSON parser reads them (parseExport).
 * Numbers are numbers, times ISO 8601, units in the value list, a missing value is null.
 */

const TITLES = { file: 'ফাইলের তথ্য (file)', signal: 'সিগনালের রেকর্ড (signals[])', candle: 'সিগনাল না আসা ক্যান্ডেলের রেকর্ড (candles[])', uptime: 'অ্যাপ চালু থাকার তালিকা (uptime[])', summary: 'সারাংশ (summary)' };
const cell = (s) => String(s).replace(/\|/g, '\\|');

/** The value list: one table per part of the file, from the schema. */
export function valueList(schema = SCHEMA) {
  return Object.entries(schema).map(([part, fields]) => [
    `### ${TITLES[part] ?? part}`,
    '| নাম | অর্থ | একক |',
    '|---|---|---|',
    ...fields.map((x) => `| ${cell(x.key)} | ${cell(x.meaning)} | ${cell(x.unit)} |`),
  ].join('\n')).join('\n\n');
}

/**
 * The components and their cautions, E/I structures and families, in the order of the
 * records' agree.code / cautionCode / eiCode / familyCode.
 */
function componentList() {
  const { components, gates } = componentsOf({ futures: { on: true } });
  return {
    'file.components': components.map((c) => ({ id: c.id, group: c.group, family: c.family ?? null, structural: Boolean(c.structural) })),
    'file.cautions': gates.map((g) => g.id),
    'file.ei': [...EI_IDS],
    'file.families': [...FAMILY_IDS],
  };
}

const block = (title, value) => `## ${title}\n\n\`\`\`json\n${JSON.stringify(value, null, 1)}\n\`\`\`\n`;

/**
 * The whole file. data: { signals, candles, uptime (segments), lastReset (ms|null),
 * trimmed, events }. now: the Export's time (ms). backup: the backup file the app keeps
 * up to date (src/records/backup.js): the same file, marked as such.
 */
export function exportText(data, now = Date.now(), { backup = false } = {}) {
  const { summary } = summarize(data);
  const merged = mergeUptime(sinceReset(data.uptime ?? [], data.lastReset)).list.map((x) => ({
    start: new Date(x.start).toISOString(), end: new Date(x.end).toISOString(), state: x.state, seconds: Math.round((x.end - x.start) / 1000),
  }));
  const facts = {
    appVersion: `${APP_VERSION} (commit: ${APP_COMMIT ?? 'নেই'}, সিগনাল-নিয়ম ${SIGNAL.ruleVersion})`,
    exportedAt: `${new Date(now).toISOString()} (স্থানীয়: ${localIso(now)})`,
    kind: backup ? 'অ্যাপের স্বয়ংক্রিয় ব্যাকআপ ফাইল (Export-এর মতোই পূর্ণ)' : 'Export (ব্যবহারকারীর নেওয়া)',
    recordsFrom: summary.periodFrom,
    lastReset: summary.lastReset ?? 'কখনো নয়',
    lastRecord: summary.periodTo,
    uptimeHours: summary.uptimeHours,
    signals: summary.signals,
    winRatePct: summary.winRatePct,
    schemaVersion: FILE_SCHEMA_VERSION,
  };
  const { file } = shaped(FILE_FIELDS, {
    'file.schemaVersion': FILE_SCHEMA_VERSION, 'file.appVersion': APP_VERSION, 'file.commit': APP_COMMIT,
    'file.ruleVersion': SIGNAL.ruleVersion, 'file.instructionsVersion': INSTRUCTIONS_VERSION,
    'file.exportedAt': new Date(now).toISOString(), 'file.lastReset': summary.lastReset,
    'file.backup': backup, 'file.events': data.events ?? [],
    ...componentList(),
  });
  const signals = [...(data.signals ?? [])].sort((a, b) => a.id - b.id);
  const candles = [...(data.candles ?? [])].sort((a, b) => a.id - b.id);
  return [
    fillInstructions(facts, valueList()),
    '',
    '# BTC M5 রেকর্ড: Export',
    '',
    block('২. সারাংশ', { file, summary }),
    block('৩. অ্যাপ চালু থাকার তালিকা', { uptime: merged }),
    block('৪. সিগনালের রেকর্ড', { signals }),
    block('৫. সিগনাল না আসা ক্যান্ডেলের রেকর্ড', { candles }),
  ].join('\n');
}

/** Reads an Export file back: { file, summary, uptime, signals, candles } from its JSON blocks. */
export function parseExport(text) {
  const out = {};
  for (const m of text.matchAll(/```json\n([\s\S]*?)\n```/g)) Object.assign(out, JSON.parse(m[1]));
  return out;
}

/** File name of an Export made at `now`. */
export function exportName(now = Date.now()) {
  const d = new Date(now), p = (n) => String(n).padStart(2, '0');
  return `btc-m5-records-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.md`;
}

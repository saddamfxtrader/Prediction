#!/usr/bin/env node
/**
 * Turns measure-sections and measure-m5 reports into the scoreboard page (Markdown), for the
 * GitHub run's Summary or to read by hand: the M5 Up/Down part first, then the Master Meter
 * per timeframe. Reads only; changes nothing.
 *
 *   node tools/scoreboard-summary.mjs <report.json> [<report.json> …] [--out scoreboard.md]
 */
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { scoreboardMarkdown } from './scoreboard.js';
import { m5Markdown } from './m5.js';

async function main() {
  const args = process.argv.slice(2);
  const oi = args.indexOf('--out');
  const out = oi >= 0 ? args[oi + 1] : null;
  const files = args.filter((a, i) => !a.startsWith('--') && (oi < 0 || i !== oi + 1));
  if (!files.length) throw new Error('usage: node tools/scoreboard-summary.mjs <report.json> … [--out file]');
  const reports = [];
  for (const f of files) reports.push(JSON.parse(await readFile(f, 'utf8')));
  const m5 = reports.filter((r) => r.kind === 'm5');
  const meter = reports.filter((r) => r.kind !== 'm5');
  const text = [...m5.map(m5Markdown), ...(meter.length ? [scoreboardMarkdown(meter)] : [])].join('\n\n---\n\n');
  if (out) await writeFile(out, `${text}\n`);
  console.log(text);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error(e.message); process.exit(1); });
}

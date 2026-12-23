/*
 * What the app knew at every close and what came after, for a sealed set: the RSI work's own state.mjs and after.mjs, run as they are on the candles tools/bridge.mjs gave them,
 * what they keep renamed (<old|now>-state, -after in its .work, not in git).   node tools/state.mjs <old|now>      ('work' needs no renaming: node ../rsi-pullback/tools/state.mjs work)
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { RSI_ROOT } from '../lib/candles.js';
const set = process.argv[2]; if (!['old', 'now'].includes(set)) throw new Error('old or now');
for (const t of ['state', 'after']) { execFileSync('node', [path.join(RSI_ROOT, 'tools', `${t}.mjs`), 'sealed'], { stdio: 'inherit' }); }
for (const t of ['state', 'after']) for (const e of ['f64', 'json']) fs.renameSync(path.join(RSI_ROOT, '.work', `sealed-${t}.${e}`), path.join(RSI_ROOT, '.work', `${set}-${t}.${e}`));

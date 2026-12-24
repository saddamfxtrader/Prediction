/* The pictures' moments. The first six are the user's own four screenshots and the two closes between the second and the fourth; the others were chosen by what the line says, never by what the price did next. */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), REPO = path.join(ROOT, '../..');
export const DATA = path.join(ROOT, 'data/candles.json');
/** at: UTC (the user's clock is 6 hours ahead: `local`); shot: the screenshot it is. */
export const MOMENTS = [
  { id: 'shot1', at: '2026-12-24T06:57:00Z', shot: 1 },
  { id: 'shot2', at: '2026-12-24T07:07:30Z', shot: 2 },
  { id: 'setup', at: '2026-12-24T07:10:40Z' },
  { id: 'after', at: '2026-12-24T07:15:40Z' },
  { id: 'shot4', at: '2026-12-24T07:25:40Z', shot: 4 },
  { id: 'shot3', at: '2026-12-24T10:40:40Z', shot: 3 },
  { id: 'sell', at: '2026-12-23T14:55:40Z' },
  { id: 'entry', at: '2026-12-22T21:45:40Z' },
  { id: 'low', at: '2026-12-24T09:55:40Z' },
];
export const local = (at) => new Date((typeof at === 'number' ? at : Date.parse(at)) + 6 * 3_600_000).toISOString().slice(11, 16);

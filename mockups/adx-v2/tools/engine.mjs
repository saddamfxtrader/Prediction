/* Works out the current engine at every candle (real and trendless) once: node mockups/adx-v2/tools/engine.mjs M15 [noise seed] */
import { engineNets } from '../lib/engine.js';
const [tf, noise = '0'] = process.argv.slice(2), t0 = Date.now(), x = await engineNets(tf, +noise);
console.log(tf, noise, x.length / 3, 'candles', ((Date.now() - t0) / 1000).toFixed(1), 's', [...x.slice(3 * 5000, 3 * 5000 + 6)].join());

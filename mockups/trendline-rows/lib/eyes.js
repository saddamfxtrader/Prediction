/* How a picture looks to other eyes (Machado, Oliveira and Fernandes 2009, full strength, on linear light), and without any colour. */
export const EYES = Object.freeze({
  protan: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  deutan: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
  tritan: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039],
  grey: [0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722],
});
const lin = Float64Array.from({ length: 256 }, (_, i) => { const x = i / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
const enc = (x) => { const y = Math.min(1, Math.max(0, x)); return 255 * (y <= 0.0031308 ? 12.92 * y : 1.055 * y ** (1 / 2.4) - 0.055); };
/** The pixels as seen by `eye` (null: as they are): a copy. */
export function seen(data, eye) {
  const out = Uint8ClampedArray.from(data), m = EYES[eye]; if (!m) return out;
  for (let i = 0; i < out.length; i += 4) { const r = lin[data[i]], g = lin[data[i + 1]], b = lin[data[i + 2]]; for (let k = 0; k < 3; k++) out[i + k] = enc(m[3 * k] * r + m[3 * k + 1] * g + m[3 * k + 2] * b); }
  return out;
}
export function look(cv, eye) { const c = cv.getContext('2d'), d = c.getImageData(0, 0, cv.width, cv.height); d.data.set(seen(d.data, eye)); c.putImageData(d, 0, 0); return cv; }

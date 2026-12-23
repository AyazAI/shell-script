import { cut } from './cut.js';
// Cuts at half size (quick, and smooth enough), then scales the mask back up.
export function cutPhoto(rgb, w, h, tip, far, hints) {
  const W = w >> 1, H = h >> 1, s = new Uint8Array(W * H * 3); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) { const i = (2 * y * w + 2 * x) * 3 + c; s[(y * W + x) * 3 + c] = (rgb[i] + rgb[i + 3] + rgb[i + w * 3] + rgb[i + w * 3 + 3]) / 4; }
  let hh = null; if (hints) { hh = new Int8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) hh[y * W + x] = hints[2 * y * w + 2 * x]; }
  const m0 = cut(s, W, H, tip.map(v => v / 2), far.map(v => v / 2), hh), mask = new Uint8Array(w * h), gray = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = y * w + x, u = Math.max(0, Math.min(W - 1.001, x / 2 - .25)), v = Math.max(0, Math.min(H - 1.001, y / 2 - .25)), X = u | 0, Y = v | 0, a = u - X, b = v - Y, q = Y * W + X; mask[k] = (m0[q] * (1 - a) + m0[q + 1] * a) * (1 - b) + (m0[q + W] * (1 - a) + m0[q + W + 1] * a) * b >= .5 ? 1 : 0; gray[k] = .3 * rgb[k * 3] + .59 * rgb[k * 3 + 1] + .11 * rgb[k * 3 + 2]; }
  return { mask, gray };
}

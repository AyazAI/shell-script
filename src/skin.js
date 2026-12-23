// Peels the colours off the photo and wraps them round the 3D shell.
// Because every turn is a scaled copy of the last, a spot that is hidden on one turn
// can often be read from the same spot on another turn.
import { mouth, turnsFor } from './shell.js';
import { rasterizer, blur } from './fit.js';

export const PH = 448, AR = 144, TURNS = 3; // steps per turn, steps round the tube, turns stored

export function peel(rgb, mask, w, h, v) {
  const n = Math.max(w, h), R = rasterizer(n, 90, 64, .012); R.draw(v);
  // how the light fell: brightness as a straight-line function of the way the surface faces
  const A = Array.from({ length: 4 }, () => new Float64Array(5)), lum = i => .3 * rgb[i * 3] + .59 * rgb[i * 3 + 1] + .11 * rgb[i * 3 + 2];
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) { const i = y * w + x, j = y * n + x; if (!mask[i] || R.id[j] !== R.id[j]) continue; const f = [R.NX[j], R.NY[j], R.NZ[j], 1], L = lum(i); for (let a = 0; a < 4; a++) { for (let b = 0; b < 4; b++) A[a][b] += f[a] * f[b]; A[a][4] += f[a] * L; } }
  for (let a = 0; a < 3; a++) A[a][a] += 40; A[3][3] += 1e-6;
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) { const q = A[j][i] / A[i][i]; for (let k = i; k < 5; k++) A[j][k] -= q * A[i][k]; }
  const S = [0, 0, 0, 0]; for (let i = 3; i >= 0; i--) { let q = A[i][4]; for (let k = i + 1; k < 4; k++) q -= A[i][k] * S[k]; S[i] = q / A[i][i]; }
  const e0 = Math.max(1, Math.round(n / 260)); let mean = 0, mc = 0; for (let i = 0; i < w * h; i += 7) if (mask[i]) { mean += lum(i); mc++; } mean /= mc || 1;
  const W = PH * TURNS, T = new Float32Array(W * AR * 3), ok = new Float32Array(W * AR), ct = Math.cos(v.tilt), st = Math.sin(v.tilt), cr = Math.cos(v.roll), sr = Math.sin(v.roll);
  const proj = (t, s) => { const g = Math.pow(v.W, t) * v.size, q = mouth(v, s), r = g * Math.max(0, 1 + q[0]), z = g * (q[1] - v.T), a = -v.hand * 2 * Math.PI * t + v.spin, x = r * Math.cos(a), y = r * Math.sin(a), u = y * ct + z * st; return [v.x + x * cr - u * sr, v.y - (x * sr + u * cr), -y * st + z * ct]; };
  for (let i = 0; i < W; i++) for (let j = 0; j < AR; j++) { const t = -(i + .5) / PH, p = proj(t, j / AR * 2 * Math.PI), X = Math.round(p[0] - .5), Y = Math.round(p[1] - .5); if (X < 1 || Y < 1 || X >= w - 1 || Y >= h - 1) continue;
    const k = Y * w + X, z = Y * n + X; if (!mask[k] || X < e0 || Y < e0 || X >= w - e0 || Y >= h - e0 || !mask[k - e0] || !mask[k + e0] || !mask[k - w * e0] || !mask[k + w * e0] || R.id[z] !== R.id[z] || Math.abs(R.id[z] - t) > .06 || R.Z[z] - p[2] > v.size * Math.pow(v.W, t) * .12) continue;
    const face = Math.abs(R.NZ[z]); if (face < .16) continue;
    const li = Math.max(mean * .45, Math.min(mean * 1.7, S[0] * R.NX[z] + S[1] * R.NY[z] + S[2] * R.NZ[z] + S[3])), f = mean / li, o = (i + j * W); const fx = Math.max(0, p[0] - .5), fy = Math.max(0, p[1] - .5), ix = fx | 0, iy = fy | 0, ax = fx - ix, ay = fy - iy, b0 = (iy * w + ix) * 3, w3 = w * 3; for (let c = 0; c < 3; c++) T[o * 3 + c] = Math.min(255, ((rgb[b0 + c] * (1 - ax) + rgb[b0 + 3 + c] * ax) * (1 - ay) + (rgb[b0 + w3 + c] * (1 - ax) + rgb[b0 + w3 + 3 + c] * ax) * ay) * f); ok[o] = face; }
  let seen = 0; for (let i = 0; i < PH; i++) for (let j = 0; j < AR; j++) if (ok[i + j * W]) seen++; seen /= PH * AR;
  // 1. the same spot, one or two turns earlier or later
  const F = Float32Array.from(T), k1 = Float32Array.from(ok);
  for (let j = 0; j < AR; j++) for (let i = 0; i < W; i++) { const o = i + j * W; if (ok[o]) continue; for (const d of [PH, -PH, 2 * PH, -2 * PH]) { const i2 = i + d; if (i2 < 0 || i2 >= W) continue; const q = i2 + j * W; if (ok[q]) { F[o * 3] = T[q * 3]; F[o * 3 + 1] = T[q * 3 + 1]; F[o * 3 + 2] = T[q * 3 + 2]; k1[o] = .6; break; } } }
  // 2. mirror along the direction of growth, so bands and spots carry on round the back
  const k2 = Float32Array.from(k1), G = Float32Array.from(F);
  for (let j = 0; j < AR; j++) { const good = []; for (let i = 0; i < W; i++) if (k1[i + j * W]) good.push(i); if (good.length < 14) continue; let a = 0; for (let i = 0; i < W; i++) { const o = i + j * W; if (k1[o]) { a = i; continue; } let b = i; while (b < W && !k1[b + j * W]) b++; let m = b >= W || (i - a <= b - i && k1[a + j * W]) ? 2 * a - i : 2 * b - i; if (m < 0 || m >= W || !k1[m + j * W]) m = good[(i * 7919) % good.length >> 0]; if (!k1[m + j * W]) m = good[0]; const q = m + j * W; for (let c = 0; c < 3; c++) G[o * 3 + c] = F[q * 3 + c]; k2[o] = .4; } }
  // 3. rows never seen (the underside): copy the nearest row that was, mirrored round the tube
  const has = []; for (let j = 0; j < AR; j++) { let c = 0; for (let i = 0; i < W; i += 4) c += k2[i + j * W] ? 1 : 0; has[j] = c > W / 8; }
  if (has.some(Boolean)) for (let j = 0; j < AR; j++) if (!has[j]) { let up = 1, dn = 1; while (!has[(j + up) % AR]) up++; while (!has[(j - dn + AR * 2) % AR]) dn++; const e = up < dn ? up : -dn; let src = (j + 2 * e + 2 * AR) % AR; if (!has[src]) src = (j + e + AR) % AR; for (let i = 0; i < W; i++) for (let c = 0; c < 3; c++) G[(i + j * W) * 3 + c] = G[(i + src * W) * 3 + c]; }
  const out = new Uint8Array(W * AR * 4); // soften only the parts that were filled in
  const B = [0, 1, 2].map(c => blur(Float32Array.from({ length: W * AR }, (_, i) => G[i * 3 + c]), W, AR, 1));
  for (let i = 0; i < W * AR; i++) { for (let c = 0; c < 3; c++) out[i * 4 + c] = ok[i] ? G[i * 3 + c] : B[c][i]; out[i * 4 + 3] = 255; }
  return { data: out, w: W, h: AR, seen };
}

// A small colour strip for shell links, which carry no photo.
export function strip(skin, n = 12) { const o = []; for (let j = 0; j < n; j++) { const c = [0, 0, 0]; let k = 0; for (let i = 0; i < PH; i += 5) for (let q = 0; q < AR / n; q += 2) { const p = (i + ((j * AR / n + q) | 0) * skin.w) * 4; for (let e = 0; e < 3; e++) c[e] += skin.data[p + e]; k++; } o.push(c.map(v => Math.round(v / k))); } return o; }
export function fromStrip(s) { const W = PH * TURNS, d = new Uint8Array(W * AR * 4), n = s.length; for (let j = 0; j < AR; j++) { const f = j / AR * n - .5, a = Math.floor(f), u = f - a, A = s[(a + n) % n], B = s[(a + 1) % n]; for (let i = 0; i < W; i++) { const p = (i + j * W) * 4; for (let e = 0; e < 3; e++) d[p + e] = A[e] * (1 - u) + B[e] * u; d[p + 3] = 255; } } return { data: d, w: W, h: AR, seen: 0 }; }
export { turnsFor };

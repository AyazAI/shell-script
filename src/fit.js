// Finds the growth rule behind a photo. No neural network: it draws candidate shells,
// compares them with the photo, and keeps nudging the numbers (CMA-ES).
import { mouth, turnsFor } from './shell.js';

export const N = 88; // the comparison happens at this size

// ---------- image helpers ----------
export function blur(a, w, h, r) {
  if (r < 1) return Float32Array.from(a);
  let s = Float32Array.from(a), d = new Float32Array(w * h);
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < h; y++) { let q = 0; for (let x = -r; x <= r; x++) q += s[y * w + Math.min(w - 1, Math.max(0, x))];
      for (let x = 0; x < w; x++) { d[y * w + x] = q / (2 * r + 1); q += s[y * w + Math.min(w - 1, x + r + 1)] - s[y * w + Math.max(0, x - r)]; } }
    for (let x = 0; x < w; x++) { let q = 0; for (let y = -r; y <= r; y++) q += d[Math.min(h - 1, Math.max(0, y)) * w + x];
      for (let y = 0; y < h; y++) { s[y * w + x] = q / (2 * r + 1); q += d[Math.min(h - 1, y + r + 1) * w + x] - d[Math.max(0, y - r) * w + x]; } }
  }
  return s;
}
export function distance(m, w, h, inside) { // chamfer distance to the nearest pixel where (m>0)!==inside
  const D = new Float32Array(w * h).fill(1e6);
  for (let i = 0; i < w * h; i++) if ((m[i] > 0) !== inside) D[i] = 0;
  const f = (i, j, c) => { if (D[j] + c < D[i]) D[i] = D[j] + c; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x;
    if (x) f(i, i - 1, 1); if (y) { f(i, i - w, 1); if (x) f(i, i - w - 1, 1.414); if (x < w - 1) f(i, i - w + 1, 1.414); } }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x;
    if (x < w - 1) f(i, i + 1, 1); if (y < h - 1) { f(i, i + w, 1); if (x) f(i, i + w - 1, 1.414); if (x < w - 1) f(i, i + w + 1, 1.414); } }
  return D;
}

// ---------- self-similarity ----------
// Seen from anywhere, growing one turn = zooming by W about the tip. So the photo, zoomed
// by the right W about the tip, lands on itself. Returns how well it does, for each zoom.
export function selfSimilar(gray, mask, w, h, ax, ay) {
  let R = 0;
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (mask[y * w + x]) R = Math.max(R, Math.hypot(x - ax, y - ay));
  const nr = 120, na = 120, lo = Math.log(Math.max(3, R * 0.035)), hi = Math.log(R), st = (hi - lo) / nr;
  const V = new Float32Array(nr * na).fill(NaN);
  for (let i = 0; i < nr; i++) { const r = Math.exp(lo + (i + .5) * st);
    for (let j = 0; j < na; j++) { const t = j / na * 2 * Math.PI, x = ax + r * Math.cos(t), y = ay + r * Math.sin(t), X = x | 0, Y = y | 0;
      if (X < 0 || Y < 0 || X >= w - 1 || Y >= h - 1 || !mask[Y * w + X]) continue;
      const u = x - X, v = y - Y, k = Y * w + X;
      V[i * na + j] = (gray[k] * (1 - u) + gray[k + 1] * u) * (1 - v) + (gray[k + w] * (1 - u) + gray[k + w + 1] * u) * v; } }
  // remove slow shading along the radius, then even out contrast
  const F = new Float32Array(nr * na).fill(NaN), win = Math.round(0.33 / st);
  for (let j = 0; j < na; j++) for (let i = 0; i < nr; i++) { if (V[i * na + j] !== V[i * na + j]) continue;
    let q = 0, qq = 0, c = 0; for (let e = Math.max(0, i - win); e <= Math.min(nr - 1, i + win); e++) { const z = V[e * na + j]; if (z === z) { q += z; qq += z * z; c++; } }
    if (c > win) F[i * na + j] = (V[i * na + j] - q / c) / (Math.sqrt(Math.max(0, qq / c - q * q / c / c)) + 6); }
  const zoom = [], score = [];
  for (let d = Math.round(0.1 / st); d * st < Math.min(1.9, (hi - lo) * 0.72); d++) {
    let xy = 0, xx = 0, yy = 0, c = 0;
    for (let i = 0; i + d < nr; i++) for (let j = 0; j < na; j++) { const p = F[i * na + j], q = F[(i + d) * na + j]; if (p === p && q === q) { xy += p * q; xx += p * p; yy += q * q; c++; } }
    zoom.push(Math.exp(d * st)); score.push(c > nr * na * 0.04 ? xy / Math.sqrt(xx * yy + 1e-9) : 0);
  }
  const peaks = [];
  for (let i = 1; i < score.length - 1; i++) if (score[i] > 0.06 && score[i] >= score[i - 1] && score[i] > score[i + 1]) {
    let m = score[i]; for (let j = i; j >= 0 && score[j] <= score[i]; j--) m = Math.min(m, score[j]);
    if (score[i] - m > 0.05) peaks.push({ W: zoom[i], score: score[i] }); }
  peaks.sort((a, b) => b.score - a.score);
  // one turn, two turns and three turns should all match, so add up the evidence at W, W^2 and W^3
  const at = l => { const i = (l - Math.log(zoom[0])) / st, k = Math.floor(i); return i < 0 || k + 1 >= score.length ? NaN : score[k] + (score[k + 1] - score[k]) * (i - k); };
  const comb = [], guess = []; for (let l = 0.2; l < 1.35; l += 0.01) { let q = 0, c = 0; [1, .7, .4].forEach((w, k) => { const e = at(l * (k + 1)); if (e === e) { q += w * e; c += w; } }); comb.push({ W: Math.exp(l), score: q / Math.sqrt(c || 1) }); }
  for (let i = 1; i < comb.length - 1; i++) if (comb[i].score > .03 && comb[i].score >= comb[i - 1].score && comb[i].score > comb[i + 1].score) guess.push(comb[i]);
  guess.sort((a, b) => b.score - a.score);
  return { zoom, score, peaks, guess };
}

// ---------- the photo, prepared for comparing ----------
// gray, mask: w*h arrays. tip: [x, y] in the same pixels.
export function prepare(gray, mask, w, h, tip) {
  let x0 = w, x1 = 0, y0 = h, y1 = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (mask[y * w + x]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const size = Math.max(x1 - x0, y1 - y0) * 1.22, ox = (x0 + x1) / 2 - size / 2, oy = (y0 + y1) / 2 - size / 2, f = size / N;
  const r = Math.max(0, Math.round(f / 2 - .5)), gb = blur(gray, w, h, r);
  const m = new Uint8Array(N * N), known = new Uint8Array(N * N), g = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const X = Math.floor(ox + (x + .5) * f), Y = Math.floor(oy + (y + .5) * f);
    if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const i = y * N + x; known[i] = 1; m[i] = mask[Y * w + X] ? 1 : 0; g[i] = gb[Y * w + X]; }
  let area = 0; for (const v of m) area += v;
  const out = distance(m, N, N, false), inn = distance(m, N, N, true);
  // dark valleys: where whorls meet there is nearly always a thin dark line
  const mf = Float32Array.from(m), g0 = g.map((v, i) => v * m[i]);
  const local = (R) => { const A = blur(g0, N, N, R), B = blur(mf, N, N, R); return A.map((v, i) => v / (B[i] + 1e-3)); };
  const wide = local(4), v = new Float32Array(N * N); let s2 = 0;
  for (let i = 0; i < N * N; i++) if (m[i]) { v[i] = wide[i] - g[i]; s2 += v[i] * v[i]; }
  const sd = Math.sqrt(s2 / area) + 3; let mean = 0;
  for (let i = 0; i < N * N; i++) { v[i] = m[i] && inn[i] > 2 ? Math.max(-1.5, Math.min(2.5, v[i] / sd)) : 0; }
  const valley = blur(v, N, N, 1); let c = 0; for (let i = 0; i < N * N; i++) if (m[i] && inn[i] > 2) { mean += valley[i]; c++; } mean /= c || 1;
  for (let i = 0; i < N * N; i++) valley[i] -= mean;
  return { m, known, g, area, out, inn, valley, tip: [(tip[0] - ox) / f, (tip[1] - oy) / f], ox, oy, f, R: Math.sqrt(area / Math.PI) };
}

// ---------- drawing a candidate ----------
// v = {W,T,a,b,q,p, tilt, spin, roll, size, x, y, hand}
export function rasterizer(n = N, steps = 24, around = 18, small = 0.025) {
  const Z = new Float32Array(n * n), id = new Float32Array(n * n), NX = new Float32Array(n * n), NY = new Float32Array(n * n), NZ = new Float32Array(n * n);
  const maxRow = steps * 11 + 2, PX = new Float32Array(maxRow * around), PY = new Float32Array(maxRow * around), PZ = new Float32Array(maxRow * around);
  const mx = new Float32Array(around), my = new Float32Array(around);
  function draw(v) {
    Z.fill(-1e9); id.fill(NaN);
    for (let j = 0; j < around; j++) { const q = mouth(v, j / around * 2 * Math.PI); mx[j] = Math.max(0, 1 + q[0]); my[j] = q[1] - v.T; }
    const T = turnsFor(v.W, small), rows = Math.max(12, Math.min(maxRow - 1, Math.ceil(T * steps))) + 1;
    const ct = Math.cos(v.tilt), st = Math.sin(v.tilt), cr = Math.cos(v.roll), sr = Math.sin(v.roll);
    for (let i = 0; i < rows; i++) { const t = -T * (1 - i / (rows - 1)), g = Math.pow(v.W, t) * v.size, A = -v.hand * 2 * Math.PI * t + v.spin, ca = Math.cos(A), sa = Math.sin(A);
      for (let j = 0; j < around; j++) { const r = g * mx[j], x = r * ca, y = r * sa, z = g * my[j], up = y * ct + z * st, k = i * around + j;
        PX[k] = v.x + x * cr - up * sr; PY[k] = v.y - (x * sr + up * cr); PZ[k] = -y * st + z * ct; } }
    for (let i = 0; i < rows - 1; i++) { const t = -T * (1 - (i + .5) / (rows - 1));
      for (let j = 0; j < around; j++) { const j2 = (j + 1) % around, a = i * around + j, b = i * around + j2, c = a + around, d = b + around;
        // quad normal from its diagonals, turned towards the viewer
        const ux = PX[d] - PX[a], uy = PY[d] - PY[a], uz = PZ[d] - PZ[a], wx = PX[c] - PX[b], wy = PY[c] - PY[b], wz = PZ[c] - PZ[b];
        let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const l = Math.hypot(nx, ny, nz) || 1, e = nz < 0 ? -1 / l : 1 / l; nx *= e; ny *= e; nz *= e;
        tri(a, b, c, t, nx, ny, nz); tri(b, d, c, t, nx, ny, nz); } }
  }
  function tri(a, b, c, t, nx, ny, nz) {
    const x0 = PX[a], y0 = PY[a], x1 = PX[b], y1 = PY[b], x2 = PX[c], y2 = PY[c];
    const X0 = Math.max(0, Math.ceil(Math.min(x0, x1, x2) - .5)), X1 = Math.min(n - 1, Math.floor(Math.max(x0, x1, x2) - .5));
    if (X0 > X1) return;
    const Y0 = Math.max(0, Math.ceil(Math.min(y0, y1, y2) - .5)), Y1 = Math.min(n - 1, Math.floor(Math.max(y0, y1, y2) - .5));
    if (Y0 > Y1) return;
    const ar = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); if (Math.abs(ar) < 1e-9) return; const q = 1 / ar;
    for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) { const px = x + .5, py = y + .5;
      const l1 = ((px - x0) * (y2 - y0) - (x2 - x0) * (py - y0)) * q; if (l1 < -1e-5) continue;
      const l2 = ((x1 - x0) * (py - y0) - (px - x0) * (y1 - y0)) * q; if (l2 < -1e-5 || l1 + l2 > 1.00001) continue;
      const z = PZ[a] + l1 * (PZ[b] - PZ[a]) + l2 * (PZ[c] - PZ[a]), k = y * n + x;
      if (z > Z[k]) { Z[k] = z; id[k] = t; NX[k] = nx; NY[k] = ny; NZ[k] = nz; } }
  }
  return { draw, Z, id, NX, NY, NZ, n };
}

// ---------- how far off is a candidate? ----------
export function makeScorer(P, self) {
  const R = rasterizer(N, 18, 14), { m, known, g, area, out, inn, valley } = P, cap = P.R * 0.5, S = new Float32Array(N * N);
  const G = new Float64Array(20);
  return function score(v, detail) {
    R.draw(v); const { id, NX, NY, NZ } = R;
    let off = 0, inter = 0, uni = 0; S.fill(0); G.fill(0); let c = 0, gy = 0, gyy = 0;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x; if (!known[i]) continue; const on = id[i] === id[i], ph = m[i];
      if (on && ph) { inter++; uni++;
        // light: brightness should be a simple function of which way the surface faces
        const a = NX[i], b = NY[i], d = NZ[i], e = g[i];
        G[0] += a * a; G[1] += a * b; G[2] += a * d; G[3] += a; G[4] += b * b; G[5] += b * d; G[6] += b; G[7] += d * d; G[8] += d; G[9] += 1; G[10] += a * e; G[11] += b * e; G[12] += d * e; G[13] += e; c++; gy += e; gyy += e * e;
        if (x && y && x < N - 1 && y < N - 1) { const r = id[i + 1], u = id[i + N]; if ((r === r && Math.abs(r - id[i]) > .4) || (u === u && Math.abs(u - id[i]) > .4)) { S[i] += 2; S[i - 1]++; S[i + 1]++; S[i - N]++; S[i + N]++; } }
      } else if (on) { uni++; off += .35 + Math.min(cap, out[i]) / (P.R * 0.16); }
      else if (ph) { uni++; off += .35 + Math.min(cap, inn[i]) / (P.R * 0.16); } }
    const iou = uni ? inter / uni : 0, L1 = off / area;
    let r2 = 0;
    if (c > 50) { const M = [[G[0] + 1, G[1], G[2], G[3], G[10]], [G[1], G[4] + 1, G[5], G[6], G[11]], [G[2], G[5], G[7] + 1, G[8], G[12]], [G[3], G[6], G[8], G[9] + .001, G[13]]];
      const b0 = [G[10], G[11], G[12], G[13]];
      for (let i = 0; i < 4; i++) { for (let j = i + 1; j < 4; j++) { const f = M[j][i] / M[i][i]; for (let k = i; k < 5; k++) M[j][k] -= f * M[i][k]; } }
      const s = [0, 0, 0, 0]; for (let i = 3; i >= 0; i--) { let q = M[i][4]; for (let k = i + 1; k < 4; k++) q -= M[i][k] * s[k]; s[i] = q / M[i][i]; }
      const tot = gyy - gy * gy / c, ex = s[0] * b0[0] + s[1] * b0[1] + s[2] * b0[2] + s[3] * b0[3] - gy * gy / c; r2 = Math.max(0, Math.min(1, ex / (tot + 1e-6))); }
    // seams: where the drawn whorls meet, the photo should have its thin dark lines, and nowhere else
    let a1 = 0, a2 = 0, a3 = 0, b1 = 0, b2 = 0, nn = 0; for (let i = 0; i < N * N; i++) if (m[i] && inn[i] > 2 && id[i] === id[i]) { const a = Math.min(3, S[i]), b = valley[i]; a1 += a; a2 += a * a; a3 += a * b; b1 += b; b2 += b * b; nn++; }
    const sm = nn > 50 ? (a3 - a1 * b1 / nn) / Math.sqrt((a2 - a1 * a1 / nn + nn * .02) * (b2 - b1 * b1 / nn + 1e-6)) : 0;
    // the tip was tapped, so the smallest whorls must be in view there
    let tipG = 1; const ti = Math.floor(v.x), tj = Math.floor(v.y); for (let y = tj - 1; y <= tj + 1; y++) for (let x = ti - 1; x <= ti + 1; x++) if (x >= 0 && y >= 0 && x < N && y < N && id[y * N + x] === id[y * N + x]) tipG = Math.min(tipG, Math.pow(v.W, id[y * N + x]));
    let L = L1 - 0.10 * r2 - 0.35 * sm + prior(v) + 0.8 * Math.max(0, tipG - .18);
    const dx = (v.x - P.tip[0]) / P.R, dy = (v.y - P.tip[1]) / P.R; L += 3.0 * (dx * dx + dy * dy);
    if (self && self.length) { let best = 0; const lw = Math.log(v.W); for (const p of self) { const d = (lw - Math.log(p.W)) / .06; if (Math.abs(d) < 5) best = Math.max(best, p.score * Math.exp(-d * d / 2)); } L -= .16 * Math.min(1, self[0].score / .15) * best / self[0].score; }
    return detail ? { loss: L, iou, r2, seam: sm, off: L1 } : L;
  };
}

// Shapes nobody has seen on a beach cost extra. Gentle inside the usual range.
function prior(v) {
  const o = (x, a, b, k) => x < a ? (a - x) * k : x > b ? (x - b) * k : 0;
  const lw = Math.log(v.W);
  return o(lw, 0.17, 1.4, 1.5) + o(v.T, -0.1, 9, 1) + o(v.a, 0.12, 1.12, 2) + o(v.b / v.a, 0.45, 1.9, .3) + o(v.b, 0.1, 2.2, 1) + o(v.q, -0.75, 0.75, 1) + o(v.p, 0, 2.2, 1)
    + 0.012 * v.q * v.q + 0.01 * v.p + o(v.tilt, 0, 1.75, 1)
    + .05 * Math.max(0, v.b - v.T) // a sunken tip is the exception
    + (v.hand < 0 ? .06 * Math.min(1, Math.max(0, v.T - .3)) : 0); // so are left-handed spires
}

// ---------- search ----------
const enc = v => [Math.log(v.W), Math.log(v.T + .3), Math.log(v.a), Math.log(v.b), v.q, v.p, v.tilt, v.spin, v.roll, Math.log(v.size), v.x, v.y];
const dec = (z, hand) => ({ W: Math.exp(Math.min(15, Math.max(.08, z[0]))), T: Math.exp(z[1]) - .3, a: Math.exp(z[2]), b: Math.exp(z[3]), q: z[4], p: Math.max(0, z[5]), tilt: z[6], spin: z[7], roll: z[8], size: Math.exp(z[9]), x: z[10], y: z[11], hand });

export function mulberry(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// Separable-plus-full CMA-ES. Small enough to read in one sitting.
export function cma(x0, sd, f, rnd, lam = 14) {
  const n = x0.length, mu = lam >> 1, w = []; let sw = 0; for (let i = 0; i < mu; i++) { w[i] = Math.log(mu + .5) - Math.log(i + 1); sw += w[i]; } let s2 = 0; for (let i = 0; i < mu; i++) { w[i] /= sw; s2 += w[i] * w[i]; }
  const me = 1 / s2, cc = (4 + me / n) / (n + 4 + 2 * me / n), cs = (me + 2) / (n + me + 5), c1 = 2 / ((n + 1.3) ** 2 + me), cm = Math.min(1 - c1, 2 * (me - 2 + 1 / me) / ((n + 2) ** 2 + me)), ds = 1 + 2 * Math.max(0, Math.sqrt((me - 1) / (n + 1)) - 1) + cs, chi = Math.sqrt(n) * (1 - 1 / (4 * n) + 1 / (21 * n * n));
  let m = x0.slice(), sg = 1, C = sd.map((s, i) => sd.map((_, j) => i === j ? s * s : 0)), pc = Array(n).fill(0), ps = Array(n).fill(0), best = { x: m, f: Infinity }, it = 0;
  const nrm = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(6.283185 * rnd());
  const chol = () => { const L = C.map(() => Array(n).fill(0)); for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) { let q = C[i][j]; for (let k = 0; k < j; k++) q -= L[i][k] * L[j][k]; L[i][j] = i === j ? Math.sqrt(Math.max(1e-14, q)) : q / L[j][j]; } return L; };
  return { best: () => best, step(k) { for (let r = 0; r < k; r++) { it++; const L = chol(), pop = [];
      for (let i = 0; i < lam; i++) { const z = Array.from({ length: n }, nrm), y = L.map((row, a) => { let q = 0; for (let b = 0; b <= a; b++) q += row[b] * z[b]; return q; }), x = m.map((v, a) => v + sg * y[a]); pop.push({ x, y, z, f: f(x) }); }
      pop.sort((a, b) => a.f - b.f); if (pop[0].f < best.f) best = { x: pop[0].x, f: pop[0].f };
      const yw = Array(n).fill(0), zw = Array(n).fill(0); for (let i = 0; i < mu; i++) for (let a = 0; a < n; a++) { yw[a] += w[i] * pop[i].y[a]; zw[a] += w[i] * pop[i].z[a]; }
      let l = 0; for (let a = 0; a < n; a++) { m[a] += sg * yw[a]; ps[a] = (1 - cs) * ps[a] + Math.sqrt(cs * (2 - cs) * me) * zw[a]; l += ps[a] * ps[a]; } l = Math.sqrt(l);
      const hs = l / Math.sqrt(1 - (1 - cs) ** (2 * it)) < (1.4 + 2 / (n + 1)) * chi ? 1 : 0;
      for (let a = 0; a < n; a++) pc[a] = (1 - cc) * pc[a] + hs * Math.sqrt(cc * (2 - cc) * me) * yw[a];
      for (let a = 0; a < n; a++) for (let b = 0; b <= a; b++) { let q = 0; for (let i = 0; i < mu; i++) q += w[i] * pop[i].y[a] * pop[i].y[b]; C[a][b] = C[b][a] = (1 - c1 - cm) * C[a][b] + c1 * (pc[a] * pc[b] + (1 - hs) * cc * (2 - cc) * C[a][b]) + cm * q; }
      sg *= Math.exp(cs / ds * (l / chi - 1)); sg = Math.min(sg, 4); } } };
}

// Starting guesses: seen from the top, tilted, and from the side; loose and tight coils.
export function starts(P, self, hands = [1, -1]) {
  let mx = 0, my = 0; for (let i = 0; i < N * N; i++) if (P.m[i]) { mx += i % N; my += i / N | 0; } mx /= P.area; my /= P.area;
  const dx = P.tip[0] - mx, dy = P.tip[1] - my, d = Math.hypot(dx, dy) / P.R, roll = -Math.atan2(dx, -dy), S = [];
  // d is near 0 when we look down on the tip and about 1 or more from the side
  const Ws = self.slice(0, 3).filter((p, i) => !i || p.score > self[0].score * .45).map(p => p.W); if (!self.length || self[0].score < .12) for (const W of [1.5, 2.1]) if (!Ws.some(q => Math.abs(Math.log(q / W)) < .15)) Ws.push(W);
  for (const hand of hands) for (const W of Ws) {
    if (d < .75) for (const [spin, tilt] of [[0, .2], [2.1, .2], [4.2, .2], [1, .6], [3.1, .6], [5.2, .6]]) S.push({ W, T: hand > 0 ? .9 : .5, a: Math.min(.95, (W - 1) / (W + 1) * 1.6), b: .6, q: 0, p: 0, tilt, spin, roll: tilt > .4 ? roll : 0, size: P.R / 1.35, x: P.tip[0], y: P.tip[1], hand });
    if (d > .3) for (const [spin, tilt, k] of [[0, 1.45, 1], [Math.PI, 1.45, 1], [-1.57, 1.45, 1], [0, .9, .7], [Math.PI, .9, .7]]) {
      const len = d * P.R * 1.9, T = Math.max(.5, 1.6 * k * d * d), size = len / (T + 1); S.push({ W, T, a: .75, b: .9, q: 0, p: 0, tilt, spin, roll, size, x: P.tip[0], y: P.tip[1], hand }); }
  }
  return S;
}

const SD = R => [.12, .22, .15, .18, .12, .1, .22, .5, .15, .12, R * .03, R * .03];

// Runs a list of starts with successive halving. Yields {v, loss} as it goes, for the live drawing.
export function* search(P, self, list, seed = 1, budget = 1) {
  const score = makeScorer(P, self), rnd = mulberry(seed), f = hand => z => score(dec(z, hand));
  let runs = list.map(s => ({ hand: s.hand, c: cma(enc(s), SD(P.R), f(s.hand), rnd) }));
  const rounds = [[22, .4], [40, .4], [70, .5], [130, 0]];
  for (const [k, keep] of rounds) {
    for (const r of runs) for (let i = 0; i < Math.ceil(k * budget / 6); i++) { r.c.step(6); if (i % 2 === 0) yield { v: dec(r.c.best().x, r.hand), loss: r.c.best().f }; }
    runs.sort((a, b) => a.c.best().f - b.c.best().f);
    if (keep) runs = runs.slice(0, Math.max(2, Math.ceil(runs.length * keep)));
  }
  const b = runs[0], v = dec(b.c.best().x, b.hand); return { v, loss: b.c.best().f, detail: score(v, true), others: runs.slice(1).map(r => ({ v: dec(r.c.best().x, r.hand), loss: r.c.best().f })) };
}
export function run(it) { let r = it.next(); while (!r.done) r = it.next(); return r.value; }
// From comparison pixels back to photo pixels.
export const toPhoto = (v, P) => ({ ...v, x: P.ox + v.x * P.f, y: P.oy + v.y * P.f, size: v.size * P.f });

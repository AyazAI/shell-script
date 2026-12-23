// Separates the shell from its background: colour models plus a minimum cut (GrabCut, Rother et al. 2004).
// rgb: Uint8 w*h*3, tip: [x,y], far: the point of the shell farthest from the tip, hints: Int8 w*h, 1 = surely shell, -1 = surely background, 0 = unknown.
import { distance } from './fit.js';

function lab(rgb, n) { const o = new Float32Array(n * 3), l = new Float32Array(256); for (let i = 0; i < 256; i++) { const c = i / 255; l[i] = c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }
  const f = t => t > .008856 ? Math.cbrt(t) : 7.787 * t + .1379;
  for (let i = 0; i < n; i++) { const r = l[rgb[i * 3]], g = l[rgb[i * 3 + 1]], b = l[rgb[i * 3 + 2]], x = f((.4124 * r + .3576 * g + .1805 * b) / .9505), y = f(.2126 * r + .7152 * g + .0722 * b), z = f((.0193 * r + .1192 * g + .9505 * b) / 1.089); o[i * 3] = 116 * y - 16; o[i * 3 + 1] = 500 * (x - y); o[i * 3 + 2] = 200 * (y - z); } return o; }

function gmm(L, idx, K = 5) { // k-means, then one full-covariance Gaussian each
  const c = [], n = idx.length; for (let k = 0; k < K; k++) { const i = idx[Math.floor((k + .5) / K * n)]; c.push([L[i * 3], L[i * 3 + 1], L[i * 3 + 2]]); }
  const as = new Uint8Array(n), step = Math.max(1, n / 4000 | 0);
  for (let it = 0; it < 8; it++) { const s = c.map(() => [0, 0, 0, 0]); for (let q = 0; q < n; q += step) { const i = idx[q] * 3; let b = 1e18, w = 0; for (let k = 0; k < K; k++) { const d = (L[i] - c[k][0]) ** 2 + (L[i + 1] - c[k][1]) ** 2 + (L[i + 2] - c[k][2]) ** 2; if (d < b) { b = d; w = k; } } as[q] = w; const t = s[w]; t[0] += L[i]; t[1] += L[i + 1]; t[2] += L[i + 2]; t[3]++; } s.forEach((t, k) => { if (t[3]) c[k] = [t[0] / t[3], t[1] / t[3], t[2] / t[3]]; }); }
  const G = c.map(m => ({ m, S: [6, 0, 0, 6, 0, 6], n: 0 })); let tot = 0;
  for (let q = 0; q < n; q += step) { const g = G[as[q]], i = idx[q] * 3, a = L[i] - g.m[0], b = L[i + 1] - g.m[1], d = L[i + 2] - g.m[2]; g.n++; tot++; g.S[0] += 0; g.s = g.s || [0, 0, 0, 0, 0, 0]; const s = g.s; s[0] += a * a; s[1] += a * b; s[2] += a * d; s[3] += b * b; s[4] += b * d; s[5] += d * d; }
  return G.filter(g => g.n > 3).map(g => { const [a, b, c2, d, e, f] = g.s.map((v, i) => v / g.n + g.S[i]); const A = d * f - e * e, B = c2 * e - b * f, C = b * e - c2 * d, det = a * A + b * B + c2 * C; return { m: g.m, i: [A / det, B / det, C / det, (a * f - c2 * c2) / det, (b * c2 - a * e) / det, (a * d - b * b) / det], k: Math.log(g.n / tot) - .5 * Math.log(det) }; }); }
function nll(G, L, i) { let s = 0; for (const g of G) { const a = L[i * 3] - g.m[0], b = L[i * 3 + 1] - g.m[1], c = L[i * 3 + 2] - g.m[2], q = g.i; s += Math.exp(g.k - .5 * (a * a * q[0] + 2 * a * b * q[1] + 2 * a * c * q[2] + b * b * q[3] + 2 * b * c * q[4] + c * c * q[5])); } return -Math.log(s + 1e-14); }

// Min cut on a 4-connected grid (Dinic). cs: source caps, ct: sink caps, ch/cv: right/down links.
function mincut(w, h, cs, ct, ch, cv) {
  const n = w * h, R = Float32Array.from(ch), Lf = Float32Array.from(ch), D = Float32Array.from(cv), U = Float32Array.from(cv), lev = new Int32Array(n), q = new Int32Array(n), it = new Uint8Array(n), S = Float32Array.from(cs), T = Float32Array.from(ct), E = 1e-4;
  for (let i = 0; i < n; i++) { const m = Math.min(S[i], T[i]); S[i] -= m; T[i] -= m; }
  // caps are stored on the node the link leaves from: R[i] i->i+1, Lf[i] i+1->i, D[i] i->i+w, U[i] i+w->i
  const cap = (i, d) => d === 0 ? (i % w < w - 1 ? R[i] : 0) : d === 1 ? (i % w ? Lf[i - 1] : 0) : d === 2 ? (i < n - w ? D[i] : 0) : (i >= w ? U[i - w] : 0);
  const push = (i, d, f) => { if (d === 0) { R[i] -= f; Lf[i] += f; } else if (d === 1) { Lf[i - 1] -= f; R[i - 1] += f; } else if (d === 2) { D[i] -= f; U[i] += f; } else { U[i - w] -= f; D[i - w] += f; } };
  const off = [1, -1, w, -w], path = new Int32Array(n), dir = new Uint8Array(n);
  for (;;) { lev.fill(-1); let a = 0, b = 0, hit = false; for (let i = 0; i < n; i++) if (S[i] > E) { lev[i] = 0; q[b++] = i; }
    while (a < b) { const i = q[a++]; if (T[i] > E) hit = true; for (let d = 0; d < 4; d++) if (cap(i, d) > E) { const j = i + off[d]; if (lev[j] < 0) { lev[j] = lev[i] + 1; q[b++] = j; } } }
    if (!hit) break; it.fill(0);
    for (let s = 0; s < n; s++) while (S[s] > E && lev[s] === 0) { let l = 0, i = s, ok = false; path[0] = s;
        for (;;) { if (T[i] > E) { ok = true; break; } let adv = false; while (it[i] < 4) { const d = it[i]; if (cap(i, d) > E && lev[i + off[d]] === lev[i] + 1) { dir[l] = d; i += off[d]; path[++l] = i; adv = true; break; } it[i]++; } if (!adv) { if (!l) break; lev[i] = -2; i = path[--l]; it[i]++; } }
        if (!ok) break; let f = Math.min(S[s], T[i]); for (let k = 0; k < l; k++) f = Math.min(f, cap(path[k], dir[k])); S[s] -= f; T[i] -= f; for (let k = 0; k < l; k++) push(path[k], dir[k], f); } }
  const m = new Uint8Array(n); for (let i = 0; i < n; i++) m[i] = lev[i] >= 0 ? 1 : 0; return m; }

export function cut(rgb, w, h, tip, far, hints) {
  const n = w * h, L = lab(rgb, n), H = Int8Array.from(hints || new Int8Array(n)), len = Math.hypot(far[0] - tip[0], far[1] - tip[1]);
  // nothing is farther from the tip than the far point, and the line between them is shell
  const along = (x, y) => { const u = Math.max(0, Math.min(1, ((x - tip[0]) * (far[0] - tip[0]) + (y - tip[1]) * (far[1] - tip[1])) / (len * len))); return Math.hypot(x - tip[0] - u * (far[0] - tip[0]), y - tip[1] - u * (far[1] - tip[1])) / len; };
  for (let i = 0; i < n; i++) if (!H[i]) { const x = i % w, y = i / w | 0, r = Math.hypot(x - tip[0], y - tip[1]) / len; if (r > 1.06) H[i] = -1; else if (r < .93 && along(x, y) < .012 + .02 * r) H[i] = 1; }
  const bw = Math.max(2, Math.round(Math.min(w, h) * .03));
  let edge = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (H[y * w + x] < 0 || ((x < bw || y < bw || x >= w - bw || y >= h - bw) && H[y * w + x] < 1)) edge.push(y * w + x);
  let be = 0, c = 0; const dd = (i, j) => (L[i * 3] - L[j * 3]) ** 2 + (L[i * 3 + 1] - L[j * 3 + 1]) ** 2 + (L[i * 3 + 2] - L[j * 3 + 2]) ** 2;
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) { const i = y * w + x; be += dd(i, i + 1) + dd(i, i + w); c += 2; } be = c / (2 * be + 1e-6);
  const ch = new Float32Array(n), cv = new Float32Array(n), g = 28; for (let i = 0; i < n; i++) { if (i % w < w - 1) ch[i] = g * Math.exp(-be * dd(i, i + 1)) + 1; if (i < n - w) cv[i] = g * Math.exp(-be * dd(i, i + w)) + 1; }
  // first guess: unlike the border, and not too far from the middle or the tip
  let B = gmm(L, edge), d = new Float32Array(n); for (let i = 0; i < n; i++) d[i] = nll(B, L, i);
  const srt = Float32Array.from(edge.map(i => d[i])).sort(), th = srt[Math.floor(srt.length * .93)] + 1, near = i => along(i % w, i / w | 0);
  let m = new Uint8Array(n); for (let i = 0; i < n; i++) m[i] = H[i] > 0 || (H[i] === 0 && ((d[i] > th && near(i) < .8) || near(i) < .13)) ? 1 : 0;
  for (let k = 0; k < 5; k++) { const fi = [], bi = []; for (let i = 0; i < n; i++) (m[i] ? fi : bi).push(i); if (fi.length < 30 || bi.length < 30) break;
    const Fg = gmm(L, fi), Bg = gmm(L, bi), cs = new Float32Array(n), ct = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = i % w, y = i / w | 0, r = Math.hypot(x - tip[0], y - tip[1]);
      if (H[i] > 0 || r < Math.min(w, h) * .02) cs[i] = 1e4; else if (H[i] < 0) ct[i] = 1e4; else { cs[i] = Math.min(30, nll(Bg, L, i)); ct[i] = Math.min(30, nll(Fg, L, i)); if (!x || !y || x === w - 1 || y === h - 1) ct[i] += 6; } }
    m = mincut(w, h, cs, ct, ch, cv); }
  return tidy(m, w, h, tip, H); }

// Keep the piece with the tip in it, fill its holes, drop thin whiskers such as feelers and shadows.
export function tidy(m, w, h, tip, H) { const n = w * h; let a = 0; for (const v of m) a += v; const r = Math.max(1.5, Math.sqrt(a) * .035), inn = distance(m, w, h, true); let core = new Uint8Array(n); for (let i = 0; i < n; i++) core[i] = m[i] && inn[i] > r ? 1 : 0;
  core = piece(core, w, h, tip); const out = distance(core, w, h, false), o = new Uint8Array(n); for (let i = 0; i < n; i++) o[i] = m[i] && out[i] <= r * 1.35 || (H && H[i] > 0) ? 1 : 0;
  // the pointed end is thin, so put it back
  for (let i = 0; i < n; i++) if (m[i] && Math.hypot(i % w - tip[0], (i / w | 0) - tip[1]) < r * 3.5) o[i] = 1;
  const hole = new Uint8Array(n), q = []; for (let i = 0; i < n; i++) { const x = i % w, y = i / w | 0; if (!o[i] && (!x || !y || x === w - 1 || y === h - 1)) { hole[i] = 1; q.push(i); } } while (q.length) { const i = q.pop(), x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < n && !o[j] && !hole[j]) { hole[j] = 1; q.push(j); } }
  for (let i = 0; i < n; i++) o[i] = hole[i] || (H && H[i] < 0) ? 0 : 1; return o; }
function piece(m, w, h, tip) { const n = w * h, id = new Int32Array(n), sz = [0], dist = [1e9]; let k = 0; for (let s = 0; s < n; s++) if (m[s] && !id[s]) { k++; sz[k] = 0; dist[k] = 1e9; const q = [s]; id[s] = k; while (q.length) { const i = q.pop(), x = i % w; sz[k]++; dist[k] = Math.min(dist[k], Math.hypot(x - tip[0], (i / w | 0) - tip[1])); for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < n && m[j] && !id[j]) { id[j] = k; q.push(j); } } }
  let b = 1, bs = -1; for (let i = 1; i <= k; i++) { const s = sz[i] / (1 + Math.max(0, dist[i] - Math.min(w, h) * .1) / (Math.min(w, h) * .1)); if (s > bs) { bs = s; b = i; } } return id.map(v => v === b ? 1 : 0); }

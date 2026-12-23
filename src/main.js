import { formula, turnsFor } from './shell.js';
import { selfSimilar, rasterizer } from './fit.js';
import { peel, strip, fromStrip, PH, AR } from './skin.js';
import { stage, tube } from './draw3d.js';
const $ = i => document.getElementById(i), ph = $('ph'), cx = ph.getContext('2d'), glc = $('gl'), S = stage(glc), A = 480;
const GAL = window.SHELLS, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const st = { id: 0, mode: 'photo', step: 'idle', k: null, fit: null, others: [], pick: 0, age: 0, R: [1, 0, 0, 0, 1, 0, 0, 0, 1], clock: null };
window.shell = st;
const now = () => st.clock ?? performance.now();
if (!S) $('say').textContent = 'This page needs WebGL2, and this browser has it switched off.';

// ---------- workers ----------
const url = URL.createObjectURL(new Blob([window.WORKER], { type: 'text/javascript' })), pool = Array.from({ length: Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 1)) }, () => new Worker(url));

// ---------- the photo ----------
async function load(src, meta) {
  document.body.classList.remove('shared');
  const id = ++st.id; pool.forEach(w => w.postMessage({ stop: 1 }));
  let img; try { img = await createImageBitmap(src instanceof Blob ? src : await (await fetch(src)).blob()); } catch { $('say').textContent = "That file didn't open as a picture. Try a JPEG or PNG."; return; }
  if (id !== st.id) return; const f = Math.min(1, 1100 / Math.max(img.width, img.height)), g = A / Math.max(img.width, img.height);
  Object.assign(st, { img, W: Math.round(img.width * f), H: Math.round(img.height * f), w: Math.max(8, Math.round(img.width * g)), h: Math.max(8, Math.round(img.height * g)), mask: null, hints: null, tip: null, far: null, meta, brush: 0, lines: null, live: null, echo: null, drag: null });
  const c = document.createElement('canvas'); c.width = st.w; c.height = st.h; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, st.w, st.h); const d = x.getImageData(0, 0, st.w, st.h).data; st.rgb = new Uint8Array(st.w * st.h * 3); for (let i = 0; i < st.w * st.h; i++) for (let k = 0; k < 3; k++) st.rgb[i * 3 + k] = d[i * 4 + k];
  ph.width = st.W; ph.height = st.H;
  document.querySelectorAll('#beach button').forEach(b => b.setAttribute('aria-pressed', String(meta?.name === b.dataset.n)));
  if (meta) { st.tip = [meta.tip[0] * st.w, meta.tip[1] * st.h]; st.far = [meta.far[0] * st.w, meta.far[1] * st.h]; await doCut(id); if (id !== st.id) return; const q = Math.max(st.w, st.h) / A; result([{ v: { ...meta.v }, iou: meta.iou }], q); }
  else { st.fit = null; st.k = null; st.growing = null; document.body.classList.add('blank'); st.step = 'drag'; st.mode = 'photo'; $('tools').hidden = true; $('say').textContent = 'Drag from the tip of the swirl to the part of the shell farthest from it.'; }
  tabs(); paint();
}
function doCut(id = st.id) { return new Promise(res => { const w = pool[0], cb = e => { if (e.data.id !== id || !e.data.mask) return; w.removeEventListener('message', cb); st.mask = e.data.mask; st.gray = Float32Array.from({ length: st.w * st.h }, (_, i) => .3 * st.rgb[i * 3] + .59 * st.rgb[i * 3 + 1] + .11 * st.rgb[i * 3 + 2]); st.cutout = null; res(); }; w.addEventListener('message', cb); w.postMessage({ id, cut: 1, rgb: st.rgb, w: st.w, h: st.h, tip: st.tip, far: st.far, hints: st.hints }); }); }
function cutout() { if (st.cutout) return st.cutout; const m = document.createElement('canvas'); m.width = st.w; m.height = st.h; const x = m.getContext('2d'), d = x.createImageData(st.w, st.h); for (let i = 0; i < st.w * st.h; i++) d.data[i * 4 + 3] = st.mask[i] ? 255 : 0; x.putImageData(d, 0, 0);
  const c = document.createElement('canvas'); c.width = st.W; c.height = st.H; const y = c.getContext('2d'); y.imageSmoothingQuality = 'high'; y.filter = `blur(${(st.W / 300).toFixed(1)}px)`; y.drawImage(m, 0, 0, st.W, st.H); y.filter = 'none'; y.globalCompositeOperation = 'source-in'; y.drawImage(st.img, 0, 0, st.W, st.H); return st.cutout = c; }

const R1 = {}; // outline and seams of a candidate, as a see-through picture
function lines(v, res) { const n = res, f = n / Math.max(st.w, st.h), r = R1[n] ||= rasterizer(n, n > 300 ? 60 : 30, n > 300 ? 40 : 22, .012); r.draw({ ...v, x: v.x * f, y: v.y * f, size: v.size * f }); const w = Math.round(st.w * f), h = Math.round(st.h * f), c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), d = x.createImageData(w, h), I = r.id;
  const wd = n > 300 ? 1 : 0; for (let y = 1; y < h - 1; y++) for (let e = 1; e < w - 1; e++) { const i = y * n + e, a = I[i]; let hit = false; for (const j of [i + 1, i + n]) { const b = I[j]; if ((a === a) !== (b === b) || (a === a && Math.abs(a - b) > .4)) hit = true; } if (hit) for (let p = 0; p <= wd; p++) for (let q = 0; q <= wd; q++) { const o = ((y + p) * w + e + q) * 4; d.data[o] = 0; d.data[o + 1] = 235; d.data[o + 2] = 225; d.data[o + 3] = 255; } } x.putImageData(d, 0, 0); return c; }

function paint() {
  if (!st.img) return; const W = st.W, H = st.H; cx.setTransform(1, 0, 0, 1, 0, 0); cx.globalAlpha = 1; cx.clearRect(0, 0, W, H); cx.imageSmoothingQuality = 'high';
  const u = W / st.w;
  if (st.mode === 'zoom' && st.mask && st.k) { // endless zoom: copies of the photo, each W times the last, sharing one tip
    const g = st.fit.W, f = still && st.clock == null ? 0 : (now() / 1000 * .42) % 1, c = cutout(), tx = st.tip[0] * u, ty = st.tip[1] * u, L = Math.hypot(st.far[0] - st.tip[0], st.far[1] - st.tip[1]) * u, t2 = st.t2 ||= document.createElement('canvas'); if (t2.width !== W || t2.height !== H) { t2.width = W; t2.height = H; } const y = t2.getContext('2d');
    for (let k = 2; k >= -3; k--) { const s = Math.pow(g, k + f - 1); if (s < .04 || s > 9) continue; y.setTransform(1, 0, 0, 1, 0, 0); y.globalCompositeOperation = 'source-over'; y.clearRect(0, 0, W, H); y.setTransform(s, 0, 0, s, tx * (1 - s), ty * (1 - s)); y.drawImage(c, 0, 0); y.setTransform(1, 0, 0, 1, 0, 0);
      if (s < .999 ) { y.globalCompositeOperation = 'destination-in'; const q = y.createRadialGradient(tx, ty, 0, tx, ty, L * s); q.addColorStop(0, '#000'); q.addColorStop(Math.max(.3, .82 / Math.sqrt(g)), '#000'); q.addColorStop(Math.min(.95, 1.05 / Math.sqrt(g)), '#0000'); y.fillStyle = q; y.fillRect(0, 0, W, H); }
      cx.globalAlpha = k + f > 1.6 ? Math.max(0, 1 - (k + f - 1.6) / .4) : 1; if (k + f - 1 > 1.0) continue; cx.drawImage(t2, 0, 0); } cx.globalAlpha = 1; return; }
  if (st.mask && st.step !== 'drag') { cx.globalAlpha = st.step === 'cut' ? .3 : st.mode === 'over' || st.step === 'search' ? .5 : 1; cx.drawImage(st.img, 0, 0, W, H); cx.globalAlpha = st.mode === 'over' || st.step === 'search' ? .75 : 1; cx.drawImage(cutout(), 0, 0); cx.globalAlpha = 1; } else cx.drawImage(st.img, 0, 0, W, H);
  if (st.step === 'search' && st.live) cx.drawImage(lines(st.live, 300), 0, 0, W, H);
  if (st.step === 'done' && st.mode === 'over') cx.drawImage(st.lines ||= lines(st.fit, Math.max(st.w, st.h)), 0, 0, W, H);
  if (st.tip && st.far && (st.step === 'drag' || st.step === 'cut')) { const a = st.tip.map(v => v * u), b = st.far.map(v => v * u); cx.lineCap = 'round'; for (const [c, l] of [['#431019', 9], ['#fff1e8', 4]]) { cx.strokeStyle = c; cx.lineWidth = l * W / 700; cx.beginPath(); cx.moveTo(...a); cx.lineTo(...b); cx.stroke(); cx.fillStyle = c; for (const p of [a, b]) { cx.beginPath(); cx.arc(...p, (l === 9 ? 13 : 9) * W / 700, 0, 7); cx.fill(); } } }
}
const pos = e => { const r = ph.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * st.w, (e.clientY - r.top) / r.height * st.h]; };
ph.onpointerdown = e => { if (st.step === 'drag') { st.tip = pos(e); st.far = pos(e); st.drag = 1; } else if (st.step === 'cut' && st.brush) { st.drag = 2; dab(pos(e)); } else return; ph.setPointerCapture(e.pointerId); paint(); };
ph.onpointermove = e => { if (st.drag === 1) { st.far = pos(e); paint(); } else if (st.drag === 2) { dab(pos(e)); } };
ph.onpointerup = async () => { const d = st.drag; st.drag = null; if (d === 1) { if (Math.hypot(st.far[0] - st.tip[0], st.far[1] - st.tip[1]) < 20) { st.tip = st.far = null; $('say').textContent = 'That was a tap. Hold on the tip and drag to the farthest part of the shell.'; paint(); return; } st.hints = new Int8Array(st.w * st.h); await recut(); } else if (d === 2) await recut(); };
function dab(p) { const r = Math.max(st.w, st.h) * .022; for (let y = Math.max(0, p[1] - r | 0); y < Math.min(st.h, p[1] + r); y++) for (let x = Math.max(0, p[0] - r | 0); x < Math.min(st.w, p[0] + r); x++) if (Math.hypot(x - p[0], y - p[1]) < r) st.hints[y * st.w + x] = st.brush; const u = st.W / st.w; cx.fillStyle = st.brush > 0 ? '#fff1e8cc' : '#431019cc'; cx.beginPath(); cx.arc(p[0] * u, p[1] * u, r * u, 0, 7); cx.fill(); }
async function recut() { const id = st.id; $('say').textContent = 'Cutting out the shell…'; await doCut(); if (id !== st.id) return; st.step = 'cut'; $('tools').hidden = false; $('say').textContent = 'The bright part is what it takes for the shell. Brush over anything it got wrong.'; paint(); }
const setBrush = b => { st.brush = st.brush === b ? 0 : b; $('padd').setAttribute('aria-pressed', String(st.brush === 1)); $('psub').setAttribute('aria-pressed', String(st.brush === -1)); };
$('padd').onclick = () => setBrush(1); $('psub').onclick = () => setBrush(-1); $('redo').onclick = () => { st.step = 'drag'; st.tip = st.far = null; st.mask = null; $('tools').hidden = true; $('say').textContent = 'Drag from the tip of the swirl to the part of the shell farthest from it.'; paint(); };

// ---------- the search ----------
$('go').onclick = () => find();
function find() {
  const id = ++st.id; st.brush && setBrush(st.brush); st.step = 'search'; st.mode = 'photo'; tabs(); $('tools').hidden = true; st.live = null; st.fit = null; st.sk = fromStrip(Array(12).fill([233, 205, 186])); if (S) S.skin(st.sk); const e = selfSimilar(st.gray, st.mask, st.w, st.h, ...st.tip); st.echo = e.guess[0]?.score || 0; let n = 0, best = Infinity, got = [], left = pool.length;
  pool.forEach((w, part) => { const cb = ({ data: d }) => { if (d.id !== id) { if (st.id !== id) w.removeEventListener('message', cb); return; } n += d.n || 0; if (d.live && d.loss < best) { best = d.loss; st.live = d.live; st.k = { ...d.live }; st.growing = null; st.age = 0; document.body.classList.remove('blank'); if (S) { st.R = camera(st.k); remesh(); fitZoom(); } words(); dials(); } $('say').textContent = `${n.toLocaleString('en')} shells drawn so far.`; paint();
      if (d.done) { w.removeEventListener('message', cb); got.push(...d.done); if (!--left) { got.sort((a, b) => a.loss - b.loss); st.tries = n; const keep = [got[0]]; for (const g of got.slice(1)) if (keep.length < 4 && keep.every(q => Math.abs(Math.log(g.v.W / q.v.W)) > .08 || g.v.hand !== q.v.hand || Math.abs(g.v.T - q.v.T) > .4 || Math.abs(g.v.tilt - q.v.tilt) > .3)) keep.push(g); result(keep, 1); } } }; w.addEventListener('message', cb); w.postMessage({ id, gray: st.gray, mask: st.mask, w: st.w, h: st.h, tip: st.tip, guess: e.guess, part, of: pool.length }); });
}
function result(list, q) { document.body.classList.remove('blank'); st.step = 'done'; st.others = list; st.pick = 0; $('tools').hidden = true; if (st.meta) st.echo = st.meta.echo; use(list[0], q); }
function use(o) { st.fit = o.v; st.k = { ...o.v }; st.lines = null; st.iou = o.iou ?? iouOf(o.v); const s = S && fine(o.v); st.sk = s; if (s) S.skin(s); st.bump = .012; match(); dials(); words(); st.mode = 'photo'; tabs(); $('say').textContent = st.meta ? '' : `Found after drawing ${st.tries.toLocaleString('en')} shells.`; paint(); $('other').disabled = st.others.length < 2; grow(); }
function fine(v) { // read the colours from a sharper copy of the photo
  const f = Math.max(1, Math.min(2, Math.max(st.W, st.H) / Math.max(st.w, st.h))), w = Math.round(st.w * f), h = Math.round(st.h * f), c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(st.img, 0, 0, w, h); const d = x.getImageData(0, 0, w, h).data, rgb = new Uint8Array(w * h * 3), m = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) { rgb[i * 3] = d[i * 4]; rgb[i * 3 + 1] = d[i * 4 + 1]; rgb[i * 3 + 2] = d[i * 4 + 2]; m[i] = st.mask[Math.min(st.h - 1, (i / w | 0) / f | 0) * st.w + Math.min(st.w - 1, i % w / f | 0)]; }
  return peel(rgb, m, w, h, { ...v, x: v.x * f, y: v.y * f, size: v.size * f }); }
function iouOf(v) { const n = Math.max(st.w, st.h), r = R1[n] ||= rasterizer(n, 60, 40, .012); r.draw(v); let a = 0, b = 0; for (let y = 0; y < st.h; y++) for (let x = 0; x < st.w; x++) { const m = st.mask[y * st.w + x], o = r.id[y * n + x] === r.id[y * n + x]; if (m && o) a++; if (m || o) b++; } return a / b; }
$('other').onclick = () => { st.pick = (st.pick + 1) % st.others.length; use(st.others[st.pick]); };

// ---------- words ----------
const near = (a, b) => Math.abs(a - b) < 1e-6, same = () => st.fit && ['W', 'T', 'a', 'b', 'q', 'p'].every(i => near(st.k[i], st.fit[i]));
function words() { const f = formula(st.k); $('bigW').textContent = f.W + '×'; const low = st.k.T >= 0 ? `− <b>${f.T}</b>` : `+ <b>${f.T.replace('−', '')}</b>`;
  $('math').innerHTML = `<div>distance from the axis = <b>${f.W}</b><sup><i>t</i></sup> (1 + <i>x</i>)</div><div>height = <b>${f.W}</b><sup><i>t</i></sup> (<i>y</i> ${low})</div><div class="where">after <i>t</i> turns. The mouth (<i>x</i>, <i>y</i>) is an oval <b>${f.a}</b> wide and <b>${f.b}</b> tall, leaning <b>${f.q}°</b>${+f.p > .05 ? `, with a tail of <b>${f.p}</b>` : ''}.</div>`;
  const m = $('marks'), v = st.fit; if (!v || !st.mask) { m.innerHTML = ''; $('note').textContent = ''; return; } const e = st.echo, ev = e > .2 ? 'clear' : e > .1 ? 'fair' : 'faint';
  m.innerHTML = same() ? `<li>Outline match <b>${Math.round(st.iou * 100)}%</b></li><li>Zoom match <b>${ev}</b></li><li>Surface visible in the photo <b>${Math.round((st.sk?.seen || 0) * 100)}%</b></li><li>Coils to the <b>${v.hand > 0 ? 'right' : 'left'}</b></li>` : '<li>You changed the numbers, so this is no longer the shell in the photo.</li>';
  const n = []; if (e <= .1) n.push('The zoom test barely matched, so treat the main number as a guess.'); if (st.iou < .88) n.push("The outline doesn't fit well. Check the cut-out, or try the runner-up."); if (v.tilt < .5) n.push('This photo looks down on the tip, so the height is mostly a guess.'); $('note').textContent = same() ? n.join(' ') : ''; }
const D = [['W', 'Growth each turn', 0, 1], ['T', 'How tall it winds', -.1, 8], ['a', 'Mouth width', .12, 1.15], ['b', 'Mouth height', .1, 2.4], ['q', 'Mouth lean', -.8, .8], ['p', 'Tail', 0, 2]];
const w2 = u => Math.exp(.16 + 9 * u ** 2.2), u2 = W => Math.max(0, (Math.log(W) - .16) / 9) ** (1 / 2.2);
function dials() { const d = $('dials'); if (!d.children.length) { for (const [k, n, lo, hi] of D) { const l = document.createElement('label'); l.innerHTML = `<span>${n}</span><output></output><input type="range" min="${lo}" max="${hi}" step="any" data-k="${k}">`; d.append(l); l.lastChild.oninput = e => { st.k[k] = k === 'W' ? w2(+e.target.value) : +e.target.value; st.age = 0; st.growing = null; remesh(); fitZoom(); dials(); words(); }; } }
  const f = formula(st.k); d.querySelectorAll('input').forEach(i => { const k = i.dataset.k; if (document.activeElement !== i) i.value = k === 'W' ? u2(st.k.W) : st.k[k]; i.previousElementSibling.textContent = f[k] + (k === 'q' ? '°' : k === 'W' ? '×' : ''); }); }
$('back').onclick = () => { if (!st.fit) return; Object.assign(st.k, st.fit); match(); dials(); words(); };

// ---------- 3D ----------
const mul = (a, b) => { const o = []; for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) o[c * 3 + r] = a[r] * b[c * 3] + a[3 + r] * b[c * 3 + 1] + a[6 + r] * b[c * 3 + 2]; return o; };
const rx = a => [1, 0, 0, 0, Math.cos(a), Math.sin(a), 0, -Math.sin(a), Math.cos(a)], ry = a => [Math.cos(a), 0, -Math.sin(a), 0, 1, 0, Math.sin(a), 0, Math.cos(a)], rz = a => [Math.cos(a), Math.sin(a), 0, -Math.sin(a), Math.cos(a), 0, 0, 0, 1];
// the photo's camera: turn about the axis, tip the axis up by 90 - tilt, then roll
const camera = v => mul(rz(v.roll), mul(rx(-v.tilt), rz(v.spin)));
function match() { const v = st.fit; st.R = camera(v); st.age = 0; remesh(); fitZoom(); st.dirty = 1; }
$('pose').onclick = () => { if (st.fit) { st.R = camera(st.fit); st.spinv = 0; st.dirty = 1; } };
let last = null; function remesh() { if (S && st.k) { last = S.mesh(st.k, st.age, st.k.hand); st.dirty = 1; } }
function fitZoom() { const V = last.v, c = [0, 0, 0]; let lo = [9, 9, 9], hi = [-9, -9, -9]; for (let i = 0; i < V.length; i += 8) for (let e = 0; e < 3; e++) { const p = V[i + e]; lo[e] = Math.min(lo[e], p); hi[e] = Math.max(hi[e], p); } for (let e = 0; e < 3; e++) c[e] = (lo[e] + hi[e]) / 2; let r = 0; for (let i = 0; i < V.length; i += 8) r = Math.max(r, Math.hypot(V[i] - c[0], V[i + 1] - c[1], V[i + 2] - c[2])); st.off = c; st.zoom = .93 / r; st.dirty = 1; }
function grow() { if (!st.k) return; if (still && st.clock == null) { st.age = 0; remesh(); return; } st.growing = now(); }
$('grow').onclick = grow;
let g0 = null; glc.onpointerdown = e => { g0 = [e.clientX, e.clientY]; glc.setPointerCapture(e.pointerId); }; glc.onpointermove = e => { if (!g0) return; const a = (e.clientX - g0[0]) * .009, b = (e.clientY - g0[1]) * .009; st.R = mul(mul(rx(b), ry(a)), st.R); g0 = [e.clientX, e.clientY]; st.dirty = 1; }; glc.onpointerup = glc.onpointercancel = () => g0 = null;
glc.tabIndex = 0; glc.onkeydown = e => { const m = { ArrowLeft: ry(-.12), ArrowRight: ry(.12), ArrowUp: rx(-.12), ArrowDown: rx(.12) }[e.key]; if (m) { st.R = mul(m, st.R); st.dirty = 1; e.preventDefault(); } };
function frame() {
  if (st.k && S) { const r = glc.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1), w = Math.round(r.width * d), h = Math.round(r.height * d); if (glc.width !== w || glc.height !== h) { glc.width = w; glc.height = h; st.dirty = 1; }
    let extra = null, z = st.zoom, off = st.off; if (st.growing != null) { const dur = 5200, u = Math.min(1, (now() - st.growing) / dur), e = 1 - (1 - u) ** 2.2, n = Math.min(4.2, Math.log(28) / Math.log(Math.min(st.k.W, 60))); st.age = -n * (1 - e); remesh(); const s = Math.pow(st.k.W, -st.age * .45); z = st.zoom * s; off = st.off.map(q => q * Math.pow(st.k.W, st.age)); extra = ry((1 - e) * 1.2); if (u >= 1) { st.growing = null; st.age = 0; remesh(); } }
    if (st.dirty || extra) { S.draw(extra ? mul(extra, st.R) : st.R, off, z, st.bump); st.dirty = 0; } }
  if (st.mode === 'zoom') paint();
}
function loop() { if (st.clock == null) frame(); requestAnimationFrame(loop); } requestAnimationFrame(loop);

// ---------- the rest ----------
function tabs() { document.querySelectorAll('#tabs button').forEach(b => { b.setAttribute('aria-pressed', String(b.dataset.m === st.mode)); b.disabled = st.step !== 'done' || !st.mask; }); }
$('tabs').onclick = e => { const m = e.target.dataset.m; if (!m || e.target.disabled) return; st.mode = m; tabs(); $('say').textContent = m === 'zoom' ? `An endless zoom, ${st.fit.W.toFixed(2)}× at a time. The better the number, the smoother it runs.` : m === 'over' ? 'Blue lines: where the rule says the outline and the seams should be.' : ''; paint(); };
$('add').onclick = () => $('file').click(); $('file').onchange = e => { if (e.target.files[0]) load(e.target.files[0]); e.target.value = ''; };
addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); const f = [...e.dataTransfer.files].find(f => f.type.startsWith('image/')); if (f) load(f); }); addEventListener('paste', e => { const f = [...e.clipboardData.files].find(f => f.type.startsWith('image/')); if (f) load(f); });
for (const g of GAL) { const b = document.createElement('button'); b.dataset.n = g.name; b.setAttribute('aria-label', g.label); b.title = g.label; b.innerHTML = `<img alt="" src="${g.thumb}">`; b.onclick = () => { load(g.src, g); scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' }); }; $('beach').append(b); }
$('credits').innerHTML = 'Photos: ' + GAL.map(g => `<a href="${g.url}">${g.label}</a> by ${g.by}`).join(', ') + '. All <a href="https://creativecommons.org/licenses/by/2.0/">CC BY 2.0</a>, resized and cut out here. The model goes back to David Raup (1966). <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC7061706/">Larsson and others (2020)</a> fitted shells from 15 landmarks on a photo.';
$('link').onclick = async () => { const k = st.k, s = strip(st.sk).flat().map(v => v.toString(16).padStart(2, '0')).join(''), u = location.href.split('#')[0] + '#' + ['W', 'T', 'a', 'b', 'q', 'p'].map(i => +k[i].toPrecision(4)).join(',') + ',' + k.hand + ',' + s; try { await navigator.clipboard.writeText(u); $('link').textContent = 'Copied'; } catch { prompt('Copy this link', u); } setTimeout(() => $('link').textContent = 'Copy a link', 1600); };
$('stl').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([solid(st.k)], { type: 'model/stl' })); a.download = 'shell.stl'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
// a closed wall: the tube, a slightly thinner tube inside it, a lip to join them, and a cap at the tip
function solid(k, size = 60) { const m = tube(k, 0, k.hand, 48, 40), { v: V, rows, ar } = m, n = ar + 1, P = [], Q = []; for (let i = 0; i < rows; i++) { let c = [0, 0, 0]; for (let j = 0; j < ar; j++) for (let e = 0; e < 3; e++) c[e] += V[(i * n + j) * 8 + e] / ar; for (let j = 0; j < ar; j++) { const o = (i * n + j) * 8, p = [V[o], V[o + 1], V[o + 2]]; P.push(p); Q.push(p.map((x, e) => c[e] + (x - c[e]) * .86)); } }
  let R = 0; for (const p of P) R = Math.max(R, Math.hypot(...p)); const f = size / R, T = [], A = (i, j) => P[i * ar + j % ar], B = (i, j) => Q[i * ar + j % ar], flip = k.hand < 0, tri = (a, b, c) => T.push(flip ? [a, c, b] : [a, b, c]); for (let i = 0; i < rows - 1; i++) for (let j = 0; j < ar; j++) { tri(A(i, j), A(i, j + 1), A(i + 1, j)); tri(A(i, j + 1), A(i + 1, j + 1), A(i + 1, j)); tri(B(i, j), B(i + 1, j), B(i, j + 1)); tri(B(i, j + 1), B(i + 1, j), B(i + 1, j + 1)); } const e = rows - 1; for (let j = 0; j < ar; j++) { tri(A(e, j), A(e, j + 1), B(e, j)); tri(A(e, j + 1), B(e, j + 1), B(e, j)); tri(A(0, j), B(0, j), A(0, j + 1)); tri(A(0, j + 1), B(0, j), B(0, j + 1)); }
  const D = new DataView(new ArrayBuffer(84 + T.length * 50)); D.setUint32(80, T.length, true); T.forEach((t, i) => { t.forEach((p, j) => p.forEach((x, q) => D.setFloat32(84 + i * 50 + 12 + j * 12 + q * 4, x * f, true))); }); return D.buffer; }
function fromLink() { const a = location.hash.slice(1).split(','); if (a.length !== 8) return false; const n = a.slice(0, 7).map(Number); if (n.some(x => !Number.isFinite(x)) || !/^([0-9a-f]{6}){12}$/.test(a[7])) return false; const c = (x, lo, hi) => Math.min(hi, Math.max(lo, x)); const k = { W: c(n[0], 1.17, 1e4), T: c(n[1], -.3, 12), a: c(n[2], .1, 1.3), b: c(n[3], .1, 3), q: c(n[4], -1, 1), p: c(n[5], 0, 3), hand: n[6] < 0 ? -1 : 1, tilt: 1.3, spin: .4, roll: 0 };
  st.k = k; st.fit = { ...k }; const s = []; for (let i = 0; i < 12; i++) s.push([0, 2, 4].map(e => parseInt(a[7].slice(i * 6 + e, i * 6 + e + 2), 16))); st.sk = fromStrip(s); S.skin(st.sk); st.bump = 0; document.body.classList.add('shared'); $('say').textContent = 'Someone sent you this shell. The link carries the rule and its colours, not the photo.'; match(); dials(); words(); tabs(); $('other').disabled = true; grow(); return true; }
Object.assign(window.shell, { load, find, frame, paint, solid, tabs, S });
if (!fromLink()) load(GAL[0].src, GAL[0]);

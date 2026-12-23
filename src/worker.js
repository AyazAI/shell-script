import * as F from './fit.js'; import { cutPhoto } from './photo.js';
let job = 0;
onmessage = async ({ data: d }) => {
  if (d.stop) { job++; return; }
  if (d.cut) { const c = cutPhoto(d.rgb, d.w, d.h, d.tip, d.far, d.hints); postMessage({ id: d.id, mask: c.mask }); return; }
  const my = ++job, P = F.prepare(d.gray, d.mask, d.w, d.h, d.tip), all = F.starts(P, d.guess), list = all.filter((_, i) => i % d.of === d.part), it = F.search(P, d.guess, list, d.part + 1);
  let last = performance.now(), n = 0, r = it.next();
  while (!r.done) { n += 84; if (performance.now() - last > 110) { last = performance.now(); postMessage({ id: d.id, part: d.part, live: F.toPhoto(r.value.v, P), loss: r.value.loss, n }); n = 0; await new Promise(f => setTimeout(f)); if (my !== job) return; } r = it.next(); }
  const out = (v, loss, iou) => ({ v: F.toPhoto(v, P), loss, iou }); postMessage({ id: d.id, part: d.part, n, done: [out(r.value.v, r.value.loss, r.value.detail.iou), ...r.value.others.map(o => out(o.v, o.loss))] });
};

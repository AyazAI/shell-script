// Fits the ready-made shells ahead of time, with a longer search than the page uses.
// node tools/gallery.mjs <photos.json> <part> <parts>   (photos.json: name, w, h, rgb file, tip, far)
import fs from 'fs';
import * as F from '../src/fit.js'; import { cutPhoto } from '../src/photo.js';
const [, , file, part = 0, parts = 1, out = '.'] = process.argv;
JSON.parse(fs.readFileSync(file)).forEach((g, i) => { if (i % parts != part) return;
  const rgb = fs.readFileSync(g.rgb), tip = [g.tip[0] * g.w, g.tip[1] * g.h], far = [g.far[0] * g.w, g.far[1] * g.h], c = cutPhoto(rgb, g.w, g.h, tip, far), ss = F.selfSimilar(c.gray, c.mask, g.w, g.h, ...tip), P = F.prepare(c.gray, c.mask, g.w, g.h, tip);
  let b = null; for (const seed of [1, 2, 3]) { const r = F.run(F.search(P, ss.guess, F.starts(P, ss.guess), seed, 1.2)); if (!b || r.loss < b.loss) b = r; }
  const v = F.toPhoto(b.v, P); for (const k in v) v[k] = +v[k].toPrecision(6);
  fs.writeFileSync(`${out}/${g.name}.json`, JSON.stringify({ v, iou: +b.detail.iou.toFixed(3), echo: +(ss.guess[0]?.score || 0).toFixed(3) })); console.log(g.name, b.loss.toFixed(3), b.detail.iou.toFixed(3), JSON.stringify(v)); });

// Made-up shells with known numbers: draw one, throw the numbers away, find them again.
// node test/made-up.js [seed] [how many]
import * as F from '../src/fit.js';
const seed = +process.argv[2] || 1, many = +process.argv[3] || 4, rnd = F.mulberry(seed * 977), U = (a, b) => a + (b - a) * rnd(), S = 300, R = F.rasterizer(S, 48, 40, .012);
for (let q = 0; q < many; q++) {
  const top = rnd() < .5, W = Math.exp(U(.33, 1)), v = top ? { W, T: U(.2, 1.4), a: Math.min(.95, (W - 1) / (W + 1) * U(1.1, 1.8)), b: U(.35, .8), q: U(-.2, .2), p: 0, tilt: U(0, .6), spin: U(0, 6.28), roll: 0, hand: 1 } : { W, T: U(1.5, 4.5), a: U(.6, .95), b: U(.7, 1.4), q: U(-.3, .3), p: U(0, .3), tilt: U(1.1, 1.6), spin: U(0, 6.28), roll: U(-3, 3), hand: 1 };
  Object.assign(v, { size: 20, x: 150, y: 150 }); R.draw(v); let b = [1e9, -1, 1e9, -1]; for (let i = 0; i < S * S; i++) if (R.id[i] === R.id[i]) { const x = i % S, y = i / S | 0; b = [Math.min(b[0], x), Math.max(b[1], x), Math.min(b[2], y), Math.max(b[3], y)]; }
  const k = 230 / Math.max(b[1] - b[0], b[3] - b[2]); v.x = 150 - ((b[0] + b[1]) / 2 - 150) * k; v.y = 150 - ((b[2] + b[3]) / 2 - 150) * k; v.size *= k; R.draw(v);
  const g = new Float32Array(S * S).fill(230), m = new Uint8Array(S * S); for (let i = 0; i < S * S; i++) if (R.id[i] === R.id[i]) { m[i] = 1; g[i] = 40 + 150 * Math.max(0, -.5 * R.NX[i] - .5 * R.NY[i] + .7 * R.NZ[i]) + (rnd() - .5) * 16; }
  const tip = [v.x + U(-4, 4), v.y + U(-4, 4)], ss = F.selfSimilar(g, m, S, S, ...tip), P = F.prepare(g, m, S, S, tip), r = F.run(F.search(P, ss.guess, F.starts(P, ss.guess), 1));
  console.log(JSON.stringify({ view: top ? 'top' : 'side', W: [v.W, r.v.W], T: [v.T, r.v.T], iou: r.detail.iou }));
}

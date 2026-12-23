// The growth model: one rule, repeated. Plain JS, no dependencies.
// A mouth of fixed shape turns about an axis, and every full turn makes it W times bigger.
// With t in turns (t = 0 is the mouth, going back in time makes it smaller) and g = W^t:
//
//   radius(t, s) = g * (1 + cx(s))      height(t, s) = g * (-T + cy(s))      angle = 2*pi*t
//
// (cx, cy) is the outline of the mouth: an oval a wide and b tall, leaning by q, with a tail p.
// The tip of the shell is the origin, so growing by one turn is the same as zooming by W about the tip.

export const KEYS = ['W', 'T', 'a', 'b', 'q', 'p'];

// One point of the mouth outline. s runs 0..2pi, 0 is the outer side, 3pi/2 is the bottom.
export function mouth(k, s) {
  const c = Math.cos(s), n = Math.sin(s);
  let x = k.a * c, y = k.b * n;
  if (n < 0 && k.p) { // the tail: pull the bottom down and pinch it, as in whelks
    const d = n * n * n * n;
    y -= k.p * d; x *= 1 - 0.75 * d * Math.min(1, k.p / (k.b + 1e-6)); x -= 0.35 * k.p * d;
  }
  const cq = Math.cos(k.q), sq = Math.sin(k.q);
  return [x * cq - y * sq, x * sq + y * cq];
}

// How many turns are worth drawing before the tube is smaller than `small`.
export const turnsFor = (W, small = 0.015, max = 11) => Math.min(max, Math.max(1.02, Math.log(1 / small) / Math.log(W)));

export function point(k, t, s, hand = 1, out = []) {
  const g = Math.pow(k.W, t), [mx, my] = mouth(k, s), r = g * (1 + mx), A = -hand * 2 * Math.PI * t;
  out[0] = r * Math.cos(A); out[1] = r * Math.sin(A); out[2] = g * (my - k.T);
  return out;
}

// The formula as text, with numbers in it.
export function formula(k) {
  const f = (x, d = 2) => (x < 0 ? '\u2212' : '') + Math.abs(x).toFixed(d);
  return { W: k.W >= 100 ? Math.round(k.W).toLocaleString('en') : f(k.W), T: f(k.T), a: f(k.a), b: f(k.b), q: f(k.q * 180 / Math.PI, 0), p: f(k.p) };
}

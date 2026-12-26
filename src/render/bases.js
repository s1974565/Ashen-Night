// Where the pieces of a swarm base (world.bases) stand: crooked pylons round the hatchery core and cables slung between them.
// The unit renderer draws them (units/bases.js) and the effects burst them (effects/bases.js), so both ask here.
import { VISUALS } from '../config/index.js';
import { createRng } from '../core/rng.js';
import { TAU, angleDiff } from '../core/math.js';

const B = VISUALS.bases;

/** The looks of a base's size (VISUALS.bases.sizes). */
export const looksOf = (base) => B.sizes[base.size] ?? B.sizes.medium;

/** Lays out a base from its place, size and furnaces: {pylons: [{kind, x, y, height, yaw, lean, fallAt}], cables: [[from, to]]}; to −1: the core. */
function layOut(base) {
  const { x, y, r } = base, { rings } = looksOf(base), rng = createRng(Math.round(x * 7 + y * 13) || 1), pylons = [], cables = [], hub = rings[0].count;
  const kept = (base.furnaces ?? []).map((f) => Math.atan2(f.y - y, f.x - x));
  rings.forEach(({ kind, count, at, height, bare, loop }, ring) => {
    const turn = rng.range(0, TAU);
    for (let i = 0; i < count; i++) {
      const even = turn + ((i + rng.range(-0.25, 0.25)) / count) * TAU, a = ring ? besideAll(even, kept) : even, d = r * rng.range(at[0], at[1]);
      const tall = rng.range(height[0], height[1]);
      pylons.push({
        kind, x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, height: tall, yaw: rng.range(0, TAU),
        lean: rng.range(-1, 1) * B.lean * Math.min(1, B.upright / tall),
        fallAt: B.fall.from + (d / r) * B.fall.spread + rng.range(0, B.fall.jitter), // from the core outward
      });
      const n = pylons.length - 1;
      if (!bare) cables.push([n, ring ? nearest(pylons, pylons[n], hub) : -1]);
      if (loop) cables.push([n, (i + 1) % count]);
    }
  });
  return { pylons, cables };
}

/** The angle a, moved to the edge of the view of the furnace (at one of `angles`) that it would stand in. */
function besideAll(a, angles) {
  for (const f of angles) {
    const off = angleDiff(f, a);
    if (Math.abs(off) < B.clear) return f + (off < 0 ? -B.clear : B.clear);
  }
  return a;
}

/** Index of the nearest of the first n pylons to p. */
function nearest(pylons, p, n) {
  let best = 0, least = Infinity;
  for (let i = 0; i < n; i++) {
    const d = (pylons[i].x - p.x) ** 2 + (pylons[i].y - p.y) ** 2;
    if (d < least) { least = d; best = i; }
  }
  return best;
}

const known = new WeakMap(); // base -> its layout
export function layoutOf(base) {
  if (!known.has(base)) known.set(base, layOut(base));
  return known.get(base);
}

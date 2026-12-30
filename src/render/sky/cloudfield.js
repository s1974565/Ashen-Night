// Where the clouds of the drop stand and what they are made of: scattered heaps and banks of soft puffs, with how much of the sun reaches each puff through the rest of its cloud.
// Numbers only; sky/cloudpuffs.js draws them.
import { RENDER } from '../../config/index.js';
import { clamp, lerp, smoothstep } from '../../core/math.js';
import { createRng } from '../../core/rng.js';
import { PUFF_SHAPES } from './cloudbake.js';

const F = RENDER.sky.deck.field, { heap: H } = F, { fade: FADE } = RENDER.sky.deck.puffs;

/** Numbers of each puff in what cloudField() gives. */
export const PUFF = 8;

/** The puffs of one cloud around its middle, x along it: [x, y (over its flat bottom), z, radius]. size: half its length, coarse: fewer and larger ones. */
function heapOf(rng, size, coarse) {
  const deep = size * rng.range(...H.deep), tall = size * rng.range(...H.tall), lobes = Array.from({ length: rng.int(...H.lobes) }, () => ({ x: rng.range(-0.7, 0.7), z: rng.range(-0.6, 0.6), up: rng.range(0.35, 1) }));
  const n = Math.round(rng.range(...H.puffs) * clamp(size / F.size[1], 0.4, 1) * (coarse ? 0.55 : 1)), puffs = [];
  for (let i = 0; i < n; i++) {
    const lobe = rng.pick(lobes), a = rng.range(-Math.PI, Math.PI), d = Math.sqrt(rng.next()), x = clamp(lobe.x + Math.cos(a) * d * 0.5, -1, 1), z = clamp(lobe.z + Math.sin(a) * d * 0.55, -1, 1);
    const edge = Math.min(1, Math.hypot(x, z)), top = tall * lobe.up * (1 - d * d) * (1 - edge * edge * 0.8), y = top * rng.next() ** 0.6;
    puffs.push([x * size, y, z * deep, size * lerp(...H.radius, edge * 0.55 + (y / tall) * 0.45) * rng.range(0.8, 1.2) * (coarse ? 1.3 : 1)]);
  }
  return puffs;
}

/** Share of the sun that reaches each puff through those that stand between. */
function shade(puffs, sun) {
  return puffs.map(([x, y, z]) => {
    let through = 0;
    for (const [ox, oy, oz, r] of puffs) {
      const dx = ox - x, dy = oy - y, dz = oz - z, along = dx * sun.x + dy * sun.y + dz * sun.z;
      if (along <= 0) continue;
      const off2 = dx * dx + dy * dy + dz * dz - along * along;
      through += Math.exp(-off2 / (r * r * 0.6)) * Math.min(1, along / r);
    }
    return Math.exp(-through * F.dense);
  });
}

/**
 * A cloud after the wind has blown `gone` units along its unit way [wx, wz]: {by: how far along that it stands from where it stood, shown: 0..1 of it}. Whole clouds that leave the field on one side come back
 * in on the other, straight across from there, so that there are as many over the battlefield after an hour as at first; toward the end of their reach they fade.
 */
export function carried({ x, z }, [wx, wz], gone) {
  const along = x * wx + z * wz, beside = z * wx - x * wz, half = Math.sqrt(F.reach ** 2 - beside ** 2), now = ((along + gone + half) % (half * 2)) - half;
  return { by: now - along, shown: 1 - smoothstep(...FADE, Math.hypot(now, beside)) };
}

/**
 * The clouds of a drop, around the place where it crosses their height. puffs: Float32Array of [x, y, z, radius, sun 0..1, height in its cloud 0..1, turn, shape 0..3] each; clouds: [{x, z (its middle), size, end (its puffs
 * are those up to this number)}].
 * cover: share of the sky below that they take; sun: toward the key light; ahead: unit [x, z] the drop looks along; closed: they are a cover, so that one stands right in the way of the drop; else it falls through what happens to be there.
 */
export function cloudField(seed, cover, sun, [ax, az], closed) {
  const rng = createRng(seed), out = [], clouds = [];
  const put = (x, y, z, size, coarse) => {
    const a = rng.range(-0.5, 0.5) + F.wind, c = Math.cos(a), s = Math.sin(a), puffs = heapOf(rng, size, coarse).map(([u, v, w, r]) => [u * c - w * s, v, u * s + w * c, r]);
    const light = shade(puffs, sun), high = Math.max(...puffs.map((p) => p[1] + p[3]));
    puffs.forEach(([u, v, w, r], i) => out.push(x + u, y + v, z + w, r, light[i], clamp((v + r * 0.4) / high, 0, 1), rng.range(-Math.PI, Math.PI), rng.int(0, PUFF_SHAPES - 1)));
    clouds.push({ x, z, size, end: out.length / PUFF });
  };
  // between the ship and the field, seen from the path: [ahead, beside, over the middle height, size]
  for (const [ahead, beside, up, size] of closed ? [F.through, ...F.path] : F.path) put(ax * ahead - az * beside, up, az * ahead + ax * beside, size, false);
  let sky = Math.PI * F.reach ** 2 * cover;
  for (let tries = 0; sky > 0 && tries < 4000 && out.length < RENDER.sky.deck.puffs.most * PUFF; tries++) {
    const d = Math.sqrt(rng.next()) * F.reach, a = rng.range(-Math.PI, Math.PI), x = Math.cos(a) * d, z = Math.sin(a) * d, size = lerp(...F.size, rng.next() ** 1.6) * (1 + (d / F.reach) * F.grow) * lerp(1, F.closed, Math.min(1, cover));
    if (clouds.some((o) => Math.hypot(o.x - x, o.z - z) < (o.size + size) * F.apart * (1.2 - cover * 0.4))) continue;
    put(x, rng.range(...F.high), z, size, d > F.fine);
    sky -= Math.PI * size * size * F.fill;
  }
  return { puffs: Float32Array.from(out), clouds };
}

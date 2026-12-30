// The shape of an open-pit mine around and under the arena (recipe.special.pit; the breakthrough's): the ground goes down a little with every field from
// the south to the north, and instead of mountains the pit's own benches climb to its rim, so the walls grow the deeper the fight gets. The arena is a
// rectangle, the pit is not: a low broken step keeps to the arena's edge, and behind it the great walls stand back by `foot`, bulging out along every
// side, winding, with bays dug into them. Everything steep lies outside the arena; inside there are only slopes that feet, shots and sight lines take as
// they come. It is open to the sky everywhere: the one dark place is the great mouth in the head wall, behind the last base.
import { PIT } from '../../config/worldgen.js';
import { along } from '../../core/growth.js';
import { clamp, lerp, smoothstep } from '../../core/math.js';
import { fbm } from '../../core/noise.js';

/** The floor at (x, y) of the arena, or at the arena's edge nearest to it: its steps bend around the deep end and wander a little. */
export function floorAt(ctx, x, y) {
  const { floor } = ctx.recipe.special.pit, cx = clamp(x, 0, ctx.w), cy = clamp(y, 0, ctx.h), u = (2 * cx) / ctx.w - 1;
  return along(floor, cy + PIT.bend * u * u + (fbm(cx / PIT.wander.scale, cy / PIT.wander.scale, ctx.seed + 59, 2) - 0.5) * PIT.wander.amount);
}

/** Where (x, y) lies on the pit's sides: 'w', 'e', 'n' or 's', the one it is farthest outside of. */
export function sideOf(ctx, x, y) {
  const out = { w: -x, e: x - ctx.w, n: -y, s: y - ctx.h };
  return Object.keys(out).reduce((a, b) => (out[b] > out[a] ? b : a));
}

/** The bay dug into the wall at (x, y): how far, in units outward, and how much of it is there (0: none, 1: its middle). */
function bayAt(ctx, x, y, side, v) {
  let deep = 0, share = 0;
  for (const b of ctx.recipe.special.pit.bays) {
    if (b.side !== side) continue;
    const off = Math.abs(v - b.at) + (fbm(x / 90, y / 90, ctx.seed + 71, 2) - 0.5) * PIT.bay.ragged, k = 1 - smoothstep(b.half, b.half + (b.corner ?? PIT.bay.corner), off);
    if (k > share) [deep, share] = [b.deep, k];
  }
  return [deep, share];
}

const SALT = { w: 0, e: 1, n: 2, s: 3 };

/** How far behind the arena's edge the great wall begins on `side`, at v along it: nothing in the corners, a wide bulge between them that runs in and out. */
export function footAt(ctx, side, v) {
  const { bulge, round, winds } = PIT.outline, t = (2 * v) / (side === 'n' || side === 's' ? ctx.w : ctx.h) - 1;
  const wind = winds.reduce((sum, { scale, amount }, i) => sum + (fbm(v / scale, SALT[side] * 9.7, ctx.seed + 87 + i, 2) - 0.5) * 2 * amount, 0);
  return Math.max(0, (bulge[side] * (1 - Math.abs(t) ** round) + wind * Math.min(1, bulge[side] / 200)) * (1 - smoothstep(0.86, 1.02, Math.abs(t))));
}

/** Benches out of an even climb z: level ground, then a face `face` of the way wide up to the next one, `step` higher. */
function bench(z, face, step) {
  const t = z / step, n = Math.floor(t);
  return (n + smoothstep(1 - face, 1, t - n)) * step;
}

/** Height of the haul road h at y, or null beyond its ends. */
export const roadLevel = ({ from: [y0, z0], to: [y1, z1] }, y) => (y > Math.max(y0, y1) || y < Math.min(y0, y1) ? null : lerp(z0, z1, (y - y0) / (y1 - y0)));

/** Ground of the pit at (x, y), `od` outside the arena (0 inside). pass: share of the wall that is left where a way leads out through it (1: all of it). */
export function pitAt(ctx, x, y, od, pass) {
  const { rim, hauls, shelves } = ctx.recipe.special.pit, floor = floorAt(ctx, x, y);
  if (od <= 0) return floor;
  const noise = (scale, salt, octaves = 2) => fbm(x / scale, y / scale, ctx.seed + salt, octaves), side = sideOf(ctx, x, y), v = side === 'n' || side === 's' ? x : y;
  const [dug, share] = bayAt(ctx, x, y, side, v), foot = footAt(ctx, side, v), deep = lerp(foot, dug + foot * PIT.bay.behind, share), { step: S, spoil: D, steep, benches } = PIT;
  // the edges of the benches wander, wide bays and small bites
  const wave = ((noise(PIT.wave[0].scale, 61) - 0.5) * PIT.wave[0].amount + (noise(PIT.wave[1].scale, 63) - 0.5) * PIT.wave[1].amount) * smoothstep(0, 240, od - deep);
  const way = Math.max(0, od - PIT.start - deep + wave), slope = Math.max(lerp(...steep, noise(700, 89)), (rim - floor) / (PIT.reach - Math.min(deep, PIT.reach * 0.6)));
  // broken ground at the edge of the arena: one low step, then heaps, up to where the wall begins
  const lap = (1 - share) * (S.high * (0.35 + 1.2 * noise(170, 91)) * smoothstep(0, S.wide, od - PIT.start + (noise(210, 93, 3) - 0.6) * S.ragged) + smoothstep(S.wide, S.wide * 3, od) * noise(130, 95) ** 2 * S.heaps);
  const climb = floor + lap + way * slope + PIT.foot * smoothstep(0, PIT.foot, way);
  // here and there a bench has slid down into scree, and two sets of them run into each other
  const slid = smoothstep(...PIT.slide.at, noise(PIT.slide.scale, 73)) * PIT.slide.most, tilt = (noise(1100, 79) - 0.5) * PIT.tilt, face = lerp(...PIT.face, noise(260, 77));
  const steps = lerp(bench(climb + tilt, face, benches[0]), bench(climb + tilt, face, benches[1]), smoothstep(0.42, 0.58, noise(900, 97))) - tilt, scree = climb - 14 + (noise(60, 75) - 0.5) * 26;
  // over the rim the plain, uneven, and the heaps that were tipped there, flat on top
  const top = rim + (noise(420, 67, 3) - 0.5) * PIT.rimRough + D.high * smoothstep(...D.at, noise(D.scale, 99) + (noise(90, 101) - 0.5) * 0.08) * smoothstep(0, 200, climb - rim);
  let z = Math.max(floor + lap, Math.min(lerp(steps, scree, slid), top));
  if (pass < 1) z = lerp(floor + od * PIT.pass, z, smoothstep(0, 1, (pass - 0.08) / 0.92));
  for (const { side: s, at, half, from, to, up } of shelves) { // a bench wide enough for the great machines
    if (s !== side) continue;
    const off = Math.abs(v - at) + (noise(200, 85) - 0.5) * 120, u = od - foot + wave * 0.3;
    z = lerp(z, floor + up, smoothstep(from - 130, from, u) * (1 - smoothstep(to, to + 160, u)) * (1 - smoothstep(half, half + 220, off)));
  }
  for (const h of hauls) {
    const level = h.side === side ? roadLevel(h, y) : null;
    if (level === null) continue;
    const at = PIT.start + deep + Math.max(0, level - floor - lap - PIT.foot) / slope + (noise(500, 81) - 0.5) * 60;
    z = lerp(level, z, smoothstep(PIT.haul.half, PIT.haul.half + PIT.haul.bank, Math.abs(od - at)));
  }
  return z;
}

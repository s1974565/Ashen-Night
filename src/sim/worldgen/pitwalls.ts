import type { Context, Pit } from './types.ts';
// The shape of an open-pit mine around and under the arena (recipe.special.pit; the breakthrough's): the ground goes down a little with every field from
// the south to the north, and instead of mountains the pit's own benches climb to its rim, so the walls grow the deeper the fight gets. The arena is a
// rectangle, the pit is not: a low broken step keeps to the arena's edge, and behind it the great walls stand back by `foot`, bulging out along every
// side, winding, with bays dug into them. Everything steep lies outside the arena; inside there are only slopes that feet, shots and sight lines take as
// they come. It is open to the sky everywhere: the one dark place is the great mouth in the head wall, behind the last base.
import { PIT } from '../../config/world/worldgen.ts';
import { along } from '../../core/world/growth.ts';
import { clamp, lerp, smoothstep } from '../../core/math.ts';
import { fbm } from '../../core/noise.ts';

/** The floor at (x, y) of the arena, or at the arena's edge nearest to it: its steps bend around the deep end and wander a little. */
export function floorAt(context: Context, positionX: number, positionY: number) {
  const { floor } = context.recipe.special!.pit!, cx = clamp(positionX, 0, context.w), cy = clamp(positionY, 0, context.h), offsetX = (2 * cx) / context.w - 1;
  return along(floor, cy + PIT.bend * offsetX * offsetX + (fbm(cx / PIT.wander.scale, cy / PIT.wander.scale, context.seed + 59, 2) - 0.5) * PIT.wander.amount);
}

/** Where (x, y) lies on the pit's sides: 'w', 'e', 'n' or 's', the one it is farthest outside of. */
export function sideOf(context: Context, positionX: number, positionY: number) {
  const out = { w: -positionX, e: positionX - context.w, n: -positionY, s: positionY - context.h };
  return (Object.keys(out) as (keyof typeof out)[]).reduce((first, second) => (out[second] > out[first] ? second : first));
}

/** The bay dug into the wall at (x, y): how far, in units outward, and how much of it is there (0: none, 1: its middle). */
function bayAt(context: Context, positionX: number, positionY: number, side: string, offsetY: number) {
  let deep = 0, share = 0;
  for (const second of context.recipe.special!.pit!.bays) {
    if (second.side !== side) continue;
    const off = Math.abs(offsetY - second.at) + (fbm(positionX / 90, positionY / 90, context.seed + 71, 2) - 0.5) * PIT.bay.ragged, slot = 1 - smoothstep(
      second.half, second.half + (second.corner ?? PIT.bay.corner), off
    );
    if (slot > share) [deep, share] = [second.deep, slot];
  }
  return [deep, share];
}

const SALT = { w: 0, e: 1, n: 2, s: 3 };

/** How far behind the arena's edge the great wall begins on `side`, at v along it: nothing in the corners, a wide bulge between them that runs in and out. */
export function footAt(context: Context, side: string, offsetY: number) {
  const { bulge, round, winds } = PIT.outline, progress = (2 * offsetY) / (side === 'n' || side === 's' ? context.w : context.h) - 1;
  const wind = winds.reduce((sum, { scale, amount }, index) => sum + (fbm(offsetY / scale, SALT[side as keyof typeof SALT] * 9.7, context.seed + 87 + index, 2) - 0.5) * 2 * amount, 0);
  return Math.max(0, (bulge[side as keyof typeof bulge] * (1 - Math.abs(progress) ** round) + wind * Math.min(1, bulge[side as keyof typeof bulge] / 200)) * (1 - smoothstep(0.86, 1.02, Math.abs(progress))));
}

/** Benches out of an even climb z: level ground, then a face `face` of the way wide up to the next one, `step` higher. */
function bench(height: number, face: number, step: number) {
  const progress = height / step, count = Math.floor(progress);
  return (count + smoothstep(1 - face, 1, progress - count)) * step;
}

/** Height of the haul road h at y, or null beyond its ends. */
export const roadLevel = (
  { from: [y0, z0], to: [y1, z1] }: Pit['hauls'][number], positionY: number
) => (positionY > Math.max(y0, y1) || positionY < Math.min(y0, y1) ? null : lerp(z0, z1, (positionY - y0) / (y1 - y0)));

/** Ground of the pit at (x, y), `od` outside the arena (0 inside). pass: share of the wall that is left where a way leads out through it (1: all of it). */
export function pitAt(context: Context, positionX: number, positionY: number, od: number, pass: number) {
  const { rim, hauls, shelves } = context.recipe.special!.pit!, floor = floorAt(context, positionX, positionY);
  if (od <= 0) return floor;
  const noise = (scale: number, salt: number, octaves = 2) => fbm(
    positionX / scale, positionY / scale, context.seed + salt, octaves
  ), side = sideOf(context, positionX, positionY), offsetY = side === 'n' || side === 's' ? positionX : positionY;
  const [dug, share] = bayAt(context, positionX, positionY, side, offsetY), foot = footAt(context, side, offsetY), deep = lerp(foot, dug + foot * PIT.bay.behind, share), { step: STEP, spoil: SPOIL, steep, benches } = PIT;
  // the edges of the benches wander, wide bays and small bites
  const wave = ((noise(PIT.wave[0].scale, 61) - 0.5) * PIT.wave[0].amount + (noise(PIT.wave[1].scale, 63) - 0.5) * PIT.wave[1].amount) * smoothstep(0, 240, od - deep);
  const way = Math.max(0, od - PIT.start - deep + wave), slope = Math.max(lerp(...steep, noise(700, 89)), (rim - floor) / (PIT.reach - Math.min(deep, PIT.reach * 0.6)));
  // broken ground at the edge of the arena: one low step, then heaps, up to where the wall begins
  const lap = (1 - share) * (STEP.high * (0.35 + 1.2 * noise(170, 91)) * smoothstep(
    0, STEP.wide, od - PIT.start + (noise(210, 93, 3) - 0.6) * STEP.ragged
  ) + smoothstep(STEP.wide, STEP.wide * 3, od) * noise(130, 95) ** 2 * STEP.heaps);
  const climb = floor + lap + way * slope + PIT.foot * smoothstep(0, PIT.foot, way);
  // here and there a bench has slid down into scree, and two sets of them run into each other
  const slid = smoothstep(...PIT.slide.at, noise(PIT.slide.scale, 73)) * PIT.slide.most, tilt = (noise(1100, 79) - 0.5) * PIT.tilt, face = lerp(...PIT.face, noise(260, 77));
  const steps = lerp(
    bench(climb + tilt, face, benches[0]), bench(climb + tilt, face, benches[1]),
    smoothstep(0.42, 0.58, noise(900, 97))
  ) - tilt, scree = climb - 14 + (noise(60, 75) - 0.5) * 26;
  // over the rim the plain, uneven, and the heaps that were tipped there, flat on top
  const top = rim + (noise(420, 67, 3) - 0.5) * PIT.rimRough + SPOIL.high * smoothstep(...SPOIL.at, noise(SPOIL.scale, 99) + (noise(90, 101) - 0.5) * 0.08) * smoothstep(0, 200, climb - rim);
  let height = Math.max(floor + lap, Math.min(lerp(steps, scree, slid), top));
  if (pass < 1) height = lerp(floor + od * PIT.pass, height, smoothstep(0, 1, (pass - 0.08) / 0.92));
  for (const { side: name, at, half, from, to, up } of shelves) { // a bench wide enough for the great machines
    if (name !== side) continue;
    const off = Math.abs(offsetY - at) + (noise(200, 85) - 0.5) * 120, offsetX = od - foot + wave * 0.3;
    height = lerp(height, floor + up, smoothstep(from - 130, from, offsetX) * (1 - smoothstep(to, to + 160, offsetX)) * (1 - smoothstep(half, half + 220, off)));
  }
  for (const home of hauls) {
    const level = home.side === side ? roadLevel(home, positionY) : null;
    if (level === null) continue;
    const at = PIT.start + deep + Math.max(0, level - floor - lap - PIT.foot) / slope + (noise(500, 81) - 0.5) * 60;
    height = lerp(level, height, smoothstep(PIT.haul.half, PIT.haul.half + PIT.haul.bank, Math.abs(od - at)));
  }
  return height;
}

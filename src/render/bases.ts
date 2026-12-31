// Where the pieces of a swarm base (world.bases) stand: crooked pylons round the hatchery core and cables slung between them.
// The unit renderer draws them (units/bases.ts) and the effects burst them (effects/bases.ts), so both ask here.
import type { Point } from '../core/math.ts';
import type { Base } from './types.ts';
import { ENEMIES, FX, VISUALS } from '../config/index.ts';
import { createRng } from '../core/rng.ts';
import { TAU, angleDiff } from '../core/math.ts';

export type Pylon = Point & { kind: string; height: number; yaw: number; lean: number; fallAt: number };

const basesLook = VISUALS.bases;

/** The looks of a base's size (VISUALS.bases.sizes). */
export const looksOf = (base: Base) => basesLook.sizes[base.size as keyof typeof basesLook.sizes] ?? basesLook.sizes.medium;

/** Shared placements for a base and its effects. A cable's second index is −1 where it meets the core. */
function layOut(base: Base) {
  const { x: posX, y: posY, r: radius } = base, { rings } = looksOf(base), rng = createRng(Math.round(posX * 7 + posY * 13) || 1), pylons: Pylon[] = [], cables: [number, number][] = [], hub = rings[0].count;
  const core = ENEMIES[base.core?.type ?? 'nest'];
  const screen = { radius: core.radius * FX.base.screen.r, height: core.height * FX.base.screen.h };
  // Plated nests have horns and roots out to 1.48 radii. Leave room for the mast's foot as well.
  const inner = rings[0].at[0] * radius;
  const start = core.scutes ? Math.max(inner, core.radius * 1.48 + rings[0].height[1] * 0.2) : inner;
  // Move the rings together, retaining at least 30% of the base radius between the inner and outer edges.
  const reach = Math.max(radius, start + radius * 0.3);
  const span = (reach - start) / (1 - rings[0].at[0]);
  const kept = (base.furnaces ?? []).map((enemy) => Math.atan2(enemy.y - posY, enemy.x - posX));
  rings.forEach(({ kind, count, at, height, bare, loop }: typeof rings[number] & { bare?: boolean; loop?: boolean }, ring) => {
    const turn = rng.range(0, TAU);
    for (let index = 0; index < count; index++) {
      const even = turn + ((index + rng.range(-0.25, 0.25)) / count) * TAU, angle = ring || start > inner ? besideAll(even, kept) : even;
      const offset = rng.range(at[0], at[1]);
      const distance = start > inner ? start + (offset - rings[0].at[0]) * span : radius * offset;
      const tall = rng.range(height[0], height[1]);
      pylons.push({
        kind, x: posX + Math.cos(angle) * distance, y: posY + Math.sin(angle) * distance, height: tall, yaw: rng.range(0, TAU),
        lean: rng.range(-1, 1) * basesLook.lean * Math.min(1, basesLook.upright / tall),
        fallAt: basesLook.fall.from + offset * basesLook.fall.spread + rng.range(0, basesLook.fall.jitter), // from the core outward
      });
      const amount = pylons.length - 1;
      if (!bare) cables.push([amount, ring ? nearest(pylons, pylons[amount], hub) : -1]);
      if (loop) cables.push([amount, (index + 1) % count]);
    }
  });
  const anchor = { x: posX, y: posY, height: core.height * basesLook.cable.core };
  return { pylons, cables, screen, reach, anchor };
}

/** The angle a, moved to the edge of the view of the furnace (at one of `angles`) that it would stand in. */
function besideAll(angle: number, angles: readonly number[]) {
  for (const direction of angles) {
    const off = angleDiff(direction, angle);
    if (Math.abs(off) < basesLook.clear) return direction + (off < 0 ? -basesLook.clear : basesLook.clear);
  }
  return angle;
}

/** Index of the nearest of the first n pylons to p. */
function nearest(pylons: Pylon[], point: Point, count: number) {
  let best = 0, least = Infinity;
  for (let index = 0; index < count; index++) {
    const distance = (pylons[index].x - point.x) ** 2 + (pylons[index].y - point.y) ** 2;
    if (distance < least) { least = distance; best = index; }
  }
  return best;
}

const known = new WeakMap<Base, ReturnType<typeof layOut>>(); // base -> its layout
export function layoutOf(base: Base) {
  if (!known.has(base)) known.set(base, layOut(base));
  return known.get(base)!;
}

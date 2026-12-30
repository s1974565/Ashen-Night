import type { Breach, Slab } from './types.ts';
// The large pieces of a wall that has fallen lie on its slope (RAMPART.breach.slabs), and whoever crosses it walks up on them: their tops are ground, too small for the cells of the height grid.
// map.breaches: [{k, x, y (the middle of the rings), a (rad, where the piece stood), box, slabs [{x, y, rot, hw, hh, top (height of its middle), east, south (how its top rises), paved}]}], one for
// every piece that is down (terrain/breach.ts), null on maps where none is. What lies there is drawn from the same list (render/props/fallenwall.ts).
import { RAMPART } from '../../config/index.ts';
import { angleDiff, clamp, lerp } from '../../core/math.ts';

const { r: radius, each } = RAMPART.outer, { back, ahead, broken, slabs: SLABS } = RAMPART.breach;

/** Height of the top of slab `s`, as if it went on for ever. */
export const slabTop = (slab: Slab, positionX: number, positionY: number) => slab.top + (positionX - slab.x) * slab.east + (positionY - slab.y) * slab.south;

/** Height of what one stands on at (x, y), where the ground is `h` high. */
export function onSlabs(breaches: Breach[], positionX: number, positionY: number, height: number) {
  let up = height;
  for (const { box, slabs } of breaches) {
    if (positionX < box.x0 || positionX > box.x1 || positionY < box.y0 || positionY > box.y1) continue;
    for (const slab of slabs) {
      const dx = positionX - slab.x, dy = positionY - slab.y, cosine = Math.cos(slab.rot), count = Math.sin(slab.rot), out = Math.max(
        Math.abs(dx * cosine + dy * count) - slab.hw, Math.abs(dy * cosine - dx * count) - slab.hh
      );
      if (out < SLABS.lip[0]) up = Math.max(up, lerp(height, slabTop(slab, positionX, positionY), clamp((SLABS.lip[0] - out) / (SLABS.lip[0] + SLABS.lip[1]), 0, 1)));
    }
  }
  return up;
}

/** The piece of the wall that stood on the way from the middle of the rings through (x, y) and fell, or undefined. */
export const breachAt = (breaches: Breach[] | null, positionX: number, positionY: number) => breaches?.find((breach) => Math.abs(angleDiff(
  breach.a, Math.atan2(positionY - breach.y, positionX - breach.x)
)) < each / 2);

/** Is the paving at (x, y) gone with a piece of the wall? */
export function isBroken(breaches: Breach[] | null, positionX: number, positionY: number) {
  const breach = breachAt(breaches, positionX, positionY), distance = breach && Math.hypot(positionX - breach.x, positionY - breach.y);
  return distance !== undefined && distance > radius - back + broken && distance < radius + ahead - broken;
}

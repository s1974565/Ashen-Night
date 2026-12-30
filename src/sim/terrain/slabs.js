// The large pieces of a wall that has fallen lie on its slope (RAMPART.breach.slabs), and whoever crosses it walks up on them: their tops are ground, too small for the cells of the height grid.
// map.breaches: [{k, x, y (the middle of the rings), a (rad, where the piece stood), box, slabs [{x, y, rot, hw, hh, top (height of its middle), east, south (how its top rises), paved}]}], one for
// every piece that is down (terrain/breach.js), null on maps where none is. What lies there is drawn from the same list (render/props/fallenwall.js).
import { RAMPART as R } from '../../config/index.js';
import { angleDiff, clamp, lerp } from '../../core/math.js';

const { r, each } = R.outer, { back, ahead, broken, slabs: S } = R.breach;

/** Height of the top of slab `s`, as if it went on for ever. */
export const slabTop = (s, x, y) => s.top + (x - s.x) * s.east + (y - s.y) * s.south;

/** Height of what one stands on at (x, y), where the ground is `h` high. */
export function onSlabs(breaches, x, y, h) {
  let up = h;
  for (const { box, slabs } of breaches) {
    if (x < box.x0 || x > box.x1 || y < box.y0 || y > box.y1) continue;
    for (const s of slabs) {
      const dx = x - s.x, dy = y - s.y, c = Math.cos(s.rot), n = Math.sin(s.rot), out = Math.max(Math.abs(dx * c + dy * n) - s.hw, Math.abs(dy * c - dx * n) - s.hh);
      if (out < S.lip[0]) up = Math.max(up, lerp(h, slabTop(s, x, y), clamp((S.lip[0] - out) / (S.lip[0] + S.lip[1]), 0, 1)));
    }
  }
  return up;
}

/** The piece of the wall that stood on the way from the middle of the rings through (x, y) and fell, or undefined. */
export const breachAt = (breaches, x, y) => breaches?.find((b) => Math.abs(angleDiff(b.a, Math.atan2(y - b.y, x - b.x))) < each / 2);

/** Is the paving at (x, y) gone with a piece of the wall? */
export function isBroken(breaches, x, y) {
  const b = breachAt(breaches, x, y), d = b && Math.hypot(x - b.x, y - b.y);
  return !!b && d > r - back + broken && d < r + ahead - broken;
}

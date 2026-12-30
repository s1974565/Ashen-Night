// The giants that walk the field (ENEMIES strides), gathered once per step: the allies keep clear of their feet.
import { ALLIES, ALLY_AI, ENEMIES } from '../../config/index.js';

const G = ALLY_AI.giants;
let giants = [], roomy = false; // roomy: each kind keeps the distance of its own
const OUT = [0, 0];

export function collectGiants(world) {
  giants = world.bigEnemies.filter((e) => !e.dead && ENEMIES[e.type].strides);
  roomy = !!world.breach;
}

/** How far machine a stays from the body of one. */
const gapOf = (a) => (roomy ? ALLIES[a.type].keeps : G.gap);

/** Does the body of one stand within `gap` of (x, y)? */
export const giantNear = (x, y, gap) => giants.some((e) => Math.hypot(e.x - x, e.y - y) < ENEMIES[e.type].radius + gap);

/** (x, y), where machine a wants to go, moved straight out of the reach of a giant. */
export function clearOfGiants(a, x, y) {
  for (const e of giants) {
    const keep = ENEMIES[e.type].radius + a.radius + gapOf(a), dx = x - e.x, dy = y - e.y, d = Math.hypot(dx, dy) || 1;
    if (d < keep) { x = e.x + (dx / d) * keep; y = e.y + (dy / d) * keep; }
  }
  OUT[0] = x; OUT[1] = y;
  return OUT;
}

/** The push (px, py) on an ally with that of every giant it is too near to added. */
export function giantPush(a, px, py) {
  for (const e of giants) {
    const { radius } = ENEMIES[e.type], dx = a.x - e.x, dy = a.y - e.y, d = Math.hypot(dx, dy) || 1, near = 1 - (d - radius - a.radius) / gapOf(a);
    if (near <= 0) continue;
    px += (dx / d) * near * G.push;
    py += (dy / d) * near * G.push;
  }
  OUT[0] = px; OUT[1] = py;
  return OUT;
}

// Where a gate lies: a wall `half` to either side of its middle (x, y), `radius` thick, whose length runs `rot` rad from east (world.structures and barriers with
// `half`, and the rows of DEFENCE). Everything beside it is told as `u` along it and `v` behind it, away from the enemy.
import { NORTH, clamp } from './math.js';

const ON = { x: 0, y: 0 };

/** The place `u` along gate g and `v` behind it: [x, y]. */
export function besideGate({ x, y, rot = 0 }, u, v = 0) {
  const c = Math.cos(rot), s = Math.sin(rot);
  return [x + c * u - s * v, y + s * u + c * v];
}

/** Which way its front looks, toward the enemy. */
export const frontOf = ({ rot = 0 }) => NORTH + rot;

/** How far (x, y) is along gate g. */
export const alongGate = ({ x: gx, y: gy, rot = 0 }, x, y) => (rot ? (x - gx) * Math.cos(rot) + (y - gy) * Math.sin(rot) : x - gx);
/** How far it is behind it; less than 0 on the enemy's side. */
export const behindGate = ({ x: gx, y: gy, rot = 0 }, x, y) => (rot ? (y - gy) * Math.cos(rot) - (x - gx) * Math.sin(rot) : y - gy);

/** The even slope of the hill behind a flood door, `v` behind it (hill: DEFENCE.barrage.hill): share of its height that is left, 0 at its foot and less than 0 where the ramp on it goes on down. */
export const hillRise = ({ crest, back }, v) => Math.min(1, (crest + back - v) / back);

/** The point of target t, a gate or anything round, that lies nearest to (x, y): {x, y}, the same object every time. */
export function nearestOn(t, x, y) {
  ON.x = t.x;
  ON.y = t.y;
  if (!t.half) return ON;
  const u = clamp(alongGate(t, x, y), -t.half, t.half);
  if (!t.rot) ON.x += u;
  else {
    ON.x += Math.cos(t.rot) * u;
    ON.y += Math.sin(t.rot) * u;
  }
  return ON;
}

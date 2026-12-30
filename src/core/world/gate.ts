type Gate = { x: number; y: number; rot?: number; half?: number };

// Where a gate lies: a wall `half` to either side of its middle (x, y), `radius` thick, whose length runs `rot` rad from east (world.structures and barriers with
// `half`, and the rows of DEFENCE). Everything beside it is told as `u` along it and `v` behind it, away from the enemy.
import { NORTH, clamp } from '../math.ts';

const ON = { x: 0, y: 0 };

/** The place `u` along gate g and `v` behind it: [x, y]. */
export function besideGate({ x, y, rot = 0 }: Gate, along: number, behind = 0): [number, number] {
  const cosine = Math.cos(rot), sine = Math.sin(rot);
  return [x + cosine * along - sine * behind, y + sine * along + cosine * behind];
}

/** Which way its front looks, toward the enemy. */
export const frontOf = ({ rot = 0 }: { rot?: number }) => NORTH + rot;

/** How far (x, y) is along gate g. */
export const alongGate = ({ x: gx, y: gy, rot = 0 }: Gate, x: number, y: number) => (rot ? (x - gx) * Math.cos(rot) + (y - gy) * Math.sin(rot) : x - gx);
/** How far it is behind it; less than 0 on the enemy's side. */
export const behindGate = ({ x: gx, y: gy, rot = 0 }: Gate, x: number, y: number) => (rot ? (y - gy) * Math.cos(rot) - (x - gx) * Math.sin(rot) : y - gy);

/** The even slope of the hill behind a flood door, `v` behind it (hill: DEFENCE.barrage.hill): share of its height that is left, 0 at its foot and less than 0 where the ramp on it goes on down. */
export const hillRise = ({ crest, back }: { crest: number; back: number }, behind: number) => Math.min(1, (crest + back - behind) / back);

/** The point of target t, a gate or anything round, that lies nearest to (x, y): {x, y}, the same object every time. */
export function nearestOn(target: Gate, x: number, y: number) {
  ON.x = target.x;
  ON.y = target.y;
  if (!target.half) return ON;
  const along = clamp(alongGate(target, x, y), -target.half, target.half);
  if (!target.rot) ON.x += along;
  else {
    ON.x += Math.cos(target.rot) * along;
    ON.y += Math.sin(target.rot) * along;
  }
  return ON;
}

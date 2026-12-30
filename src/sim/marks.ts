import type { StrikeDef, World } from './types.ts';
import type { Point } from '../core/math.ts';
// The ground that a strike marks: where it lies from the throw on until its last round is down. Whoever asks whether a place is in it, may be struck there or has to get out of it asks here: the closed cores of a night
// (ward.ts), the marks under the crosshair (underfire.ts), the allies (squad/danger.ts), the carriers of the convoy (director/flight.ts).
import { DEADLY_KINDS, STRIKES } from '../config/index.ts';
import { GOLDEN, TAU } from '../core/math.ts';
import { isJet, isSalvo, laneHalf } from './salvo.ts';

const KINDS = new Set(DEADLY_KINDS);

/** Does strike `id` kill whoever stands where it comes down? */
export const isDeadly = (id: string) => KINDS.has(STRIKES[id]?.kind);

/** How far beyond the ground that a strike marks its outermost rounds still hurt. */
export const rimOf = (def: StrikeDef) => (isSalvo(def) ? def.splash / 2 : 0);

/** Calls fn(x, y) for `samples` places spread evenly over the ground of a strike thrown at `at` along (dirX, dirY). */
export function overGround(def: StrikeDef, { x: worldX, y: worldY }: Point, dirX: number, dirY: number, samples: number, fn: (positionX: number, positionY: number) => void) {
  const lane = isJet(def) ? def.length : 0, half = isJet(def) ? laneHalf(def) - def.splash / 2 : 0;
  const radius = def.spread ?? def.radius ?? 0;
  for (let index = 0; index < samples; index++) {
    const alongShare = (index + 0.5) / samples, across = (index * GOLDEN) % 1;
    if (lane) {
      const along = alongShare * lane, side = (across * 2 - 1) * half;
      fn(worldX + dirX * along - dirY * side, worldY + dirY * along + dirX * side);
    } else fn(worldX + Math.cos(across * TAU) * Math.sqrt(alongShare) * radius, worldY + Math.sin(across * TAU) * Math.sqrt(alongShare) * radius);
  }
}

/** Does a strike thrown at `at` along (dirX, dirY) reach (x, y), or `more` beside its ground? */
export function reaches(def: StrikeDef, at: Point, dirX: number, dirY: number, worldX: number, worldY: number, more: number) {
  const dx = worldX - at.x, dy = worldY - at.y;
  if (!isJet(def) || !def.length) return Math.hypot(dx, dy) < (isSalvo(def) && def.spread ? def.spread + def.splash / 2 : def.radius ?? 0) + more;
  const alongShare = dx * dirX + dy * dirY, across = dy * dirX - dx * dirY;
  return alongShare > -def.splash - more && alongShare < def.length + def.splash / 2 + more && Math.abs(across) < laneHalf(def) - def.splash / 2 + more;
}

/** Goes over the beacons (from the throw on) and the salvos (until their last round) on the field: test(def, at {x, y}, dirX, dirY, own: called by the player); true as soon as it says so. What comes down in pods is left out. */
export const someCall = (
  world: World, test: (def: StrikeDef, at: Point, dirX: number, dirY: number, own: boolean) => boolean | void
) => world.beacons.some((beacon) => !beacon.pods && test(world.arsenal[beacon.id], beacon.prey ?? { x: beacon.tx, y: beacon.ty }, beacon.dirX, beacon.dirY, !!beacon.own))
  || world.strikes.some((strike) => test(strike.def, strike, strike.dirX, strike.dirY, !!strike.own));

/** Does what the player has called hurt whoever comes to (x, y) while it lasts, or passes within `more` of that ground? Fires and beams count until they are out. all: whoever called it. */
export function underFire(world: World, worldX: number, worldY: number, more: number, all = false) {
  return someCall(world, (def, at, dirX, dirY, own) => (all || own) && KINDS.has(def.kind) && reaches(def, at, dirX, dirY, worldX, worldY, rimOf(def) + more))
    || world.fields.some((field) => (all || field.own) && field.def.dps && Math.hypot(worldX - field.x, worldY - field.y) < field.def.radius + more);
}

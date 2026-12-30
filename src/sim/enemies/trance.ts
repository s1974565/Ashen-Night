import type { EnemyDef, Enemy, World, Trance } from '../types.ts';
import type { Point } from '../../core/math.ts';
// The swarm listens (TRANCE): a sound runs outward in all directions, whoever it reaches slows down until it hardly moves and does nothing until it is over; then they come to one by one.
// world.trance {x, y (where it comes from), z (how high over the field), speed (of the sound), t (s since it set out, below 0 before that), until (when it is over)} or null. Of a machine: rapt, how far
// it is gone, 0..1.
import { TRANCE } from '../../config/index.ts';
import { approach, smoothstep } from '../../core/math.ts';
import { fadeHazards } from '../hazards.ts';
import { restState, setState } from './body.ts';
import { steer } from './senses.ts';

const { over, ragged, slow: [SOON, LATE], crawl, beam, stir, wake, rest } = TRANCE;
/** What ends by itself before a machine listens. */
const BUSY = new Set(['emerge', 'leap', 'rise', 'stagger']);

/** Each machine's own share 0..1 for the k-th thing in which they differ: no dice, so that the fight stays the same. */
const own = (id: number, slot: number) => (id * 0.618034 * slot) % 1;

/** In `lead` s a sound that lasts `seconds` sets out from (x, y), z over the field. */
export function entrance(world: World, { x: worldX, y: worldY, z: height = 0 }: Point & { z?: number }, seconds: number, lead = 0) {
  const { w: width, h: heightZ } = world.arena, far = Math.hypot(Math.max(worldX, width - worldX), Math.max(worldY, heightZ - worldY), height);
  world.trance = { x: worldX, y: worldY, z: height, speed: far / over, t: -lead, until: seconds };
}

/** How far it has come. */
export const reachOf = ({ speed, t: time }: Trance) => Math.max(0, time) * speed;

/** The sound is over: from now on they come to. */
export const isWaking = ({ trance }: World) => !!trance && trance.t >= trance.until;

export function updateTrance(world: World, dt: number) {
  const { trance } = world;
  if (trance && (trance.t += dt) > trance.until + stir + wake) world.trance = null;
}

/** How still it is at (x, y), 0..1: for a machine by its id, without one for the place. */
export function stillness({ trance }: World, worldX: number, worldY: number, id = 0) {
  if (!trance) return 0;
  const { t: time, until, speed } = trance, reached = Math.hypot(worldX - trance.x, worldY - trance.y, trance.z) / speed + own(id, 1) * ragged, wakes = until + own(id, 5) * stir;
  return smoothstep(reached, reached + SOON + (LATE - SOON) * own(id, 3), time) * (1 - smoothstep(wakes, wakes + wake, time));
}

/** What the sound does to a machine in this step. True: it only listens. */
export function listen(world: World, enemy: Enemy, def: EnemyDef, dt: number) {
  if (!world.trance) {
    enemy.rapt = 0;
    return false;
  }
  enemy.rapt = BUSY.has(enemy.state) ? 0 : stillness(world, enemy.x, enemy.y, enemy.id);
  if (!enemy.rapt) return false;
  enemy.slow = Math.min(enemy.slow, paceOf(enemy)); // what it waits for to strike again comes no sooner
  enemy.cd = Math.max(enemy.cd, rest);
  for (const key in enemy.cds) enemy.cds[key] = Math.max(enemy.cds[key], rest);
  if (isWaking(world)) return false;
  if (enemy.state !== restState(def)) {
    fadeHazards(world, enemy, beam);
    setState(enemy, restState(def));
  }
  if (def.flying) enemy.z += (def.altitude![1] - enemy.z) * approach(def.zRate! * enemy.rapt, dt); // fliers hover high up
  return true;
}

/** Share of its pace that it keeps. */
export const paceOf = ({ rapt }: Enemy) => 1 - rapt * (1 - crawl);

/** It goes on the way it looks, slower and slower (paceOf). */
export function keepOn(enemy: Enemy) {
  steer.x = Math.cos(enemy.facing);
  steer.y = Math.sin(enemy.facing);
}

import type { EnemyType, Enemy, Hazard, World, Telegraph, Triple } from './types.ts';
// Telegraphs: every area attack is shown on the ground before it lands.
import { ENEMIES, ENEMY_AI, FAIRNESS } from '../config/index.ts';
import { clamp, lerp } from '../core/math.ts';
import { hullTop } from './hull.ts';
import { heightAt } from './terrain.ts';

type Lob = Hazard & { ox: number; oy: number };
export const isLob = (hazard: Hazard): hazard is Lob => hazard.ox !== undefined && hazard.oy !== undefined;

/** Absolute position on the arc used by both the shield collision and the visible projectile. */
export function lobPoint(world: World, shot: Lob, progress: number, out: Triple) {
  const path = ENEMY_AI.lob, distance = Math.hypot(shot.x - shot.ox, shot.y - shot.oy);
  const arc = clamp(distance * path.arc, path.minArc, path.maxArc);
  out[0] = lerp(shot.ox, shot.x, progress);
  out[1] = lerp(shot.oy, shot.y, progress);
  out[2] = heightAt(world.map, out[0], out[1]) + path.lift
    + lerp(shot.oz ?? 0, hullTop(world, shot.x, shot.y), progress) + 4 * arc * progress * (1 - progress);
  return out;
}

/**
 * What one attack of a machine may still take from the player, as shares of their full armour: {left, pace: at most so much a tick}; undefined where its type sets no limit (`most`).
 * Whatever belongs to the same attack shares one. A beam that comes after them spreads it over all the time it burns.
 */
export function purseOf(type: EnemyType | undefined, { kind, runs, active }: Partial<Hazard> = {}) {
  const { most } = ENEMIES[type!] ?? {};
  return most! && { left: most, pace: kind === 'line' && active && !runs ? (most * ENEMY_AI.beamTick) / active : most };
}

/** Show a telegraph (never shorter than FAIRNESS.minTelegraph) and return the stored hazard. no: the how manieth of the night. */
export function addHazard(world: World, telegraph: Telegraph): Hazard {
  const total = Math.max(FAIRNESS.minTelegraph, telegraph.t);
  const hz = { no: world.telegraphs++, purse: purseOf(telegraph.owner?.type ?? telegraph.by, telegraph), ...telegraph, t: total, total, lasts: telegraph.active, tick: 0 } as Hazard;
  world.hazards.push(hz);
  world.events.emit(
    'telegraph',
    { kind: telegraph.kind, x: telegraph.x, y: telegraph.y, r: telegraph.r, source: telegraph.source, t: total, enemy: telegraph.owner?.type, at: telegraph.at ?? telegraph.owner?.tk, gate: telegraph.gate ?? !!telegraph.owner?.siege?.half }
  );
  return hz;
}

/** An attacker lets go: what it has shown is taken back, a beam that burns dies down within `within` s. */
export function fadeHazards(world: World, owner: Enemy, within: number) {
  world.hazards = world.hazards.filter((hazard) => hazard.owner !== owner || hazard.firing);
  for (const hazard of world.hazards) if (hazard.owner === owner) hazard.active = Math.min(hazard.active, within);
}

/** Take an attacker's telegraphs back (it was stunned, or walks away): nothing lands untold, nothing told stays behind. */
export function cancelHazards(world: World, owner?: Enemy) {
  world.hazards = world.hazards.filter((hazard) => hazard.owner !== owner);
}

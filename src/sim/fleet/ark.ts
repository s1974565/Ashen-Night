import type { Fleet, World } from '../types.ts';
// The gun of the ark (world.fleet.ark): one shot after a long while, kilometres beyond the horizon. Nobody near is ever hurt by it, but the front of its blast sweeps those away who are still far out on the plain.
// world.fleet.fronts: [{x, y, t: s since the blast}]. Event: arkShot {x, y, r, delay, first (the first of the night)}; its blast is an `explosion` of source 'ark'.
import { ARMADA, ENEMIES } from '../../config/index.ts';
import { dist2 } from '../../core/math.ts';
import { damageEnemy, explode, sweepTide } from '../combat.ts';

const { ark: ARK } = ARMADA, FIELD = 12000, LATEST = (ARK.far[1] + FIELD) / ARK.front; // FIELD: units, wider than all there is of it

/** Its next mark: the gun is laid on it in time (core/flight/ark.ts laidBy). */
export function markNext({ rng, arena: { w: width } }: World, { ark, line }: Fleet) {
  const angle = ARK.bearings[ark.shots % ARK.bearings.length] + rng.range(-1, 1) * ARK.stray, far = rng.range(...ARK.far);
  Object.assign(ark, { was: ark.mark, mark: { x: width / 2 + Math.sin(angle) * far, y: line - Math.cos(angle) * far } });
}

export function fireArk(world: World, fleet: Fleet, dt: number) {
  const { ark, rounds } = fleet;
  ark.t -= dt;
  if (ark.t > 0) return;
  ark.t += ARK.every;
  const { x: worldX, y: worldY } = ark.mark!, first = !ark.shots++;
  markNext(world, fleet);
  rounds.push({ x: worldX, y: worldY, t: ARK.delay, kind: 'ark' });
  world.events.emit('arkShot', { x: worldX, y: worldY, r: ARK.r, delay: ARK.delay, first });
}

export function landArk(world: World, worldX: number, worldY: number) {
  explode(world, worldX, worldY, ARK.r, ARK.damage, { source: 'ark' });
  world.fleet!.fronts.push({ x: worldX, y: worldY, t: 0 });
}

/** The fronts run over the plain. */
export function runFronts(world: World, { fronts, line }: Fleet, dt: number) {
  for (const flash of fronts) {
    flash.t += dt;
    const r2 = (flash.t * ARK.front) ** 2, hit = (worldX: number, worldY: number) => line - worldY > ARK.spares && dist2(worldX, worldY, flash.x, flash.y) < r2;
    if (flash.t * ARK.front < ARK.far[0] - FIELD) continue; // nobody is out there
    sweepTide(world, hit);
    for (const enemy of world.bigEnemies) if (!enemy.dead && ENEMIES[enemy.type].boss && hit(enemy.x, enemy.y) && !(flash.met ??= new Set()).has(enemy)) { flash.met.add(enemy); damageEnemy(world, enemy, ENEMIES[enemy.type].hp * ARK.giants); }
  }
  if (fronts[0]?.t > LATEST) fronts.shift();
}

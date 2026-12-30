import type { Mix, EnemyDef, Enemy, Hazard, World } from '../types.ts';
import type { Obstacle } from '../terrain.ts';
// How far a run gets (the charger's): what is told on the ground ends where it will be stopped.
import { alongGate, behindGate } from '../../core/world/gate.ts';
import { dist2 } from '../../core/math.ts';
import { OBSTACLE_RULES, RAMPART } from '../../config/index.ts';
import { addHazard } from '../hazards.ts';
import { nearList, smashes } from '../terrain.ts';

const STEP = 10; // units between two looks along the way
const WIDEST = RAMPART.outer.thick + RAMPART.outer.foot; // no wall has a wider foot
/** How far before an obstacle its foot keeps e; whoever is inside stands right behind it. */
const footOf = (enemy: Enemy, obstacle: Obstacle) => (enemy.afield === false ? 0 : (obstacle.foot ?? 0));

/** Would e (radius r) be stopped at (x, y): by anything it does not smash, a shut gate or a dome? */
function stopsAt(world: World, enemy: Enemy, worldX: number, worldY: number, radius: number, tier: number) {
  const { map, structures, domes } = world, near = nearList(map, worldX, worldY, radius + (map.crown ? WIDEST : 0));
  for (let offset = 0; offset < near.length; offset += 2) if ((near[offset + 1] as number) < radius + footOf(enemy, near[offset] as Obstacle) && !smashes(near[offset] as Obstacle, tier)) return true;
  return structures.some((structure) => structure.half && structure.hp > 0 && Math.abs(behindGate(structure, worldX, worldY)) < structure.radius + radius && Math.abs(alongGate(structure, worldX, worldY)) < structure.half + radius)
    || domes.some((dome) => enemy.within !== dome && dist2(worldX, worldY, dome.x, dome.y) < (dome.r + radius) ** 2);
}

/** So many of `far` units it gets along (ux, uy): to where its front meets what is in its way. */
function runLength(world: World, enemy: Enemy, { radius }: EnemyDef, ux: number, uy: number, far: number) {
  const tier = (OBSTACLE_RULES.crushTier as Mix)[enemy.type] ?? 0;
  for (let distance = 0; distance < far; distance += STEP) if (stopsAt(world, enemy, enemy.x + ux * distance, enemy.y + uy * distance, radius, tier)) return Math.min(far, distance + radius);
  return far;
}

/** Shows the run that e is about to make, the way it faces (e.dirX, e.dirY), and returns its hazard. */
export function tellRun(world: World, enemy: Enemy, def: EnemyDef<'charger'>) {
  enemy.told = addHazard(
    world,
    { kind: 'line', x: enemy.x, y: enemy.y, x2: enemy.x, y2: enemy.y, w: def.radius * 2.2, t: def.windup, damage: 0, visualOnly: true, owner: enemy, source: 'charge', as: -1 }
  );
  keepTold(world, enemy, def);
  return enemy.told;
}

/** Whatever falls while it is told opens the way behind it. */
export function keepTold(world: World, enemy: Enemy, def: EnemyDef<'charger'>) {
  const told = enemy.told as Hazard, { rev } = world.map;
  if (told.as === rev) return;
  told.as = rev;
  const far = runLength(world, enemy, def, enemy.dirX, enemy.dirY, def.dashSpeed * def.dashTime);
  told.x2 = told.x + enemy.dirX * far;
  told.y2 = told.y + enemy.dirY * far;
}

import type { World } from '../types.ts';
import type { Giants, Pressure, Wave } from './types.ts';
// What a stage of a long battle sends besides its stream (config/missions/campaign.ts siege, config/missions/convoy.ts stages): assaults one after another, and groups
// of big machines in turn.
import { ENEMIES } from '../../config/index.ts';
import { nextShare, scaled } from '../../core/battle/heads.ts';
import { fieldRoom } from '../enemies.ts';
import { spawnGroup } from './ambush.ts';
import { startAssault } from './assault.ts';
import { bringBosses, walking } from './bosses.ts';

/** How many of the swarm walk or fly the field, or wait for room on it. */
const afield = (world: World) => world.enemies.reduce((count, enemy) => count + (enemy.dead || ENEMIES[enemy.type].static ? 0 : 1), world.queue.n);

/**
 * The swarm comes in surges: once `high` of it are on the field or wait for room, it has spent itself, and nothing new sets off until no more than `low` are left, or `rest` s have passed. A stage without `surge` never stops for breath:
 * it keeps the field full, or the share `left` of it.
 * clocks.ebbT: s for which it still draws breath, 0 while it comes. left: 0..1, what the fight has left of its strength, for smaller surges. True while it comes.
 */
export function surge(world: World, clocks: { ebbT: number }, { surge: wave }: Wave, deltaTime: number, left = 1) {
  const count = afield(world);
  if (!wave) {
    clocks.ebbT = left < 1 && count >= fieldRoom(world) * left ? deltaTime : 0;
    return clocks.ebbT === 0;
  }
  const { high, low, rest } = wave;
  if (clocks.ebbT > 0) clocks.ebbT = count <= low ? 0 : Math.max(0, clocks.ebbT - deltaTime);
  else if (count >= high * left) clocks.ebbT = rest;
  return clocks.ebbT === 0;
}

/** The next colossi, by BREACH.colossi; they wait until there is room for all of a turn. clocks: {colossusT (s until they are due), colossi (how many turns were taken)}. At the player's setting of the numbers a turn may bring nobody. */
export function sendColossi(world: World, clocks: Giants, { every, most, turns }: { every: number, most: Record<string, number>, turns: number[] }, deltaTime: number) {
  clocks.colossusT = Math.max(0, clocks.colossusT - deltaTime);
  const of = (slot: number) => turns[slot % turns.length], before = Array.from({ length: clocks.colossi }, (_, index) => of(index)).reduce((sum, index) => sum + index, 0), count = nextShare(before, of(clocks.colossi), world.swarm);
  if (clocks.colossusT > 0 || walking(world).length + count > scaled(most[world.difficulty], world.swarm)) return;
  clocks.colossi++;
  clocks.colossusT = every;
  if (count) bringBosses(world, 'colossus', count);
}

/** clocks: {assaultT, bigT (s to the next of each), bigs (how many groups came)}. left: as in surge. */
export function press(world: World, clocks: Pressure, { assault, big }: Wave, deltaTime: number, left = 1) {
  clocks.assaultT -= deltaTime;
  if (assault && clocks.assaultT <= 1e-9) {
    clocks.assaultT = assault.every;
    startAssault(world, Math.round(assault.budget * left), assault.formation);
  }
  clocks.bigT -= deltaTime;
  if (!big || clocks.bigT > 0) return;
  clocks.bigT = big.every;
  spawnGroup(world, ...big.groups[clocks.bigs++ % big.groups.length] as [string, number, string?]);
}

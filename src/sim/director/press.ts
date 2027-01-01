import type { World } from '../types.ts';
import type { Giants, Pressure, Wave } from './types.ts';
// What a stage of a long battle sends besides its stream (config/missions/campaign.ts siege, config/missions/convoy.ts stages): assaults one after another, and groups
// of big machines in turn.
import { nextShare, scaled } from '../../core/battle/heads.ts';
import { spawnGroup } from './ambush.ts';
import { startAssault } from './assault.ts';
import { bringBosses, walking } from './bosses.ts';

/** The next colossi, by BREACH.colossi; they wait until there is room for all of a turn. clocks: {colossusT (s until they are due), colossi (how many turns were taken)}. At the player's setting of the numbers a turn may bring nobody. */
export function sendColossi(world: World, clocks: Giants, { every, most, turns }: { every: number, most: Record<string, number>, turns: number[] }, deltaTime: number) {
  clocks.colossusT = Math.max(0, clocks.colossusT - deltaTime);
  const of = (slot: number) => turns[slot % turns.length], before = Array.from({ length: clocks.colossi }, (_, index) => of(index)).reduce((sum, index) => sum + index, 0), count = nextShare(before, of(clocks.colossi), world.swarm);
  if (clocks.colossusT > 0 || walking(world).filter((enemy) => enemy.type === 'colossus').length + count > scaled(most[world.difficulty], world.swarm)) return;
  clocks.colossi++;
  clocks.colossusT = every;
  if (count) bringBosses(world, 'colossus', count);
}

/** clocks: {assaultT, bigT (s to the next of each), bigs (how many groups came)}. left: the share of the regular assault budget still available. */
export function press(world: World, clocks: Pressure, { assault, big }: Wave, deltaTime: number, left = 1) {
  clocks.assaultT -= deltaTime;
  if (assault && clocks.assaultT <= 1e-9) {
    clocks.assaultT = assault.every;
    const { special } = assault;
    clocks.assaultN = (clocks.assaultN ?? 0) + 1;
    const formation = special?.wave === clocks.assaultN ? special.formation : assault.formation;
    startAssault(world, Math.round(assault.budget * left), formation);
  }
  clocks.bigT -= deltaTime;
  if (!big || clocks.bigT > 0) return;
  clocks.bigT = big.every;
  spawnGroup(world, ...big.groups[clocks.bigs++ % big.groups.length] as [string, number, string?]);
}

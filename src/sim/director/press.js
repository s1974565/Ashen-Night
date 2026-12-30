// What a stage of a long battle sends besides its stream (config/missions.js siege, config/convoy.js stages): assaults one after another, and groups
// of big machines in turn.
import { ENEMIES } from '../../config/index.js';
import { nextShare, scaled } from '../../core/heads.js';
import { fieldRoom } from '../enemies.js';
import { spawnGroup } from './ambush.js';
import { startAssault } from './assault.js';
import { bringBosses, walking } from './bosses.js';

/** How many of the swarm walk or fly the field, or wait for room on it. */
const afield = (world) => world.enemies.reduce((n, e) => n + (e.dead || ENEMIES[e.type].static ? 0 : 1), world.queue.n);

/**
 * The swarm comes in surges: once `high` of it are on the field or wait for room, it has spent itself, and nothing new sets off until no more than `low` are left, or `rest` s have passed. A stage without `surge` never stops for breath:
 * it keeps the field full, or the share `left` of it.
 * clocks.ebbT: s for which it still draws breath, 0 while it comes. left: 0..1, what the fight has left of its strength, for smaller surges. True while it comes.
 */
export function surge(world, clocks, { surge: wave }, dt, left = 1) {
  const n = afield(world);
  if (!wave) {
    clocks.ebbT = left < 1 && n >= fieldRoom(world) * left ? dt : 0;
    return clocks.ebbT === 0;
  }
  const { high, low, rest } = wave;
  if (clocks.ebbT > 0) clocks.ebbT = n <= low ? 0 : Math.max(0, clocks.ebbT - dt);
  else if (n >= high * left) clocks.ebbT = rest;
  return clocks.ebbT === 0;
}

/** The next colossi, by BREACH.colossi; they wait until there is room for all of a turn. clocks: {colossusT (s until they are due), colossi (how many turns were taken)}. At the player's setting of the numbers a turn may bring nobody. */
export function sendColossi(world, clocks, { every, most, turns }, dt) {
  clocks.colossusT = Math.max(0, clocks.colossusT - dt);
  const of = (k) => turns[k % turns.length], before = Array.from({ length: clocks.colossi }, (_, k) => of(k)).reduce((sum, n) => sum + n, 0), n = nextShare(before, of(clocks.colossi), world.swarm);
  if (clocks.colossusT > 0 || walking(world).length + n > scaled(most[world.difficulty], world.swarm)) return;
  clocks.colossi++;
  clocks.colossusT = every;
  if (n) bringBosses(world, 'colossus', n);
}

/** clocks: {assaultT, bigT (s to the next of each), bigs (how many groups came)}. left: as in surge. */
export function press(world, clocks, { assault, big }, dt, left = 1) {
  clocks.assaultT -= dt;
  if (assault && clocks.assaultT <= 0) {
    clocks.assaultT = assault.every;
    startAssault(world, Math.round(assault.count * left), assault.mix);
  }
  clocks.bigT -= dt;
  if (!big || clocks.bigT > 0) return;
  clocks.bigT = big.every;
  spawnGroup(world, ...big.groups[clocks.bigs++ % big.groups.length]);
}

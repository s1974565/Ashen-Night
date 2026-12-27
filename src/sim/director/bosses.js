// The bosses on the field, as many as come: which of them the game follows (world.boss), which one the player fights, and where they walk in.
import { BOSS_FOE, BOSS_GROUP, ENEMIES, GIANT } from '../../config/index.js';
import { TAU, dist, dist2 } from '../../core/math.js';
import { spawnEnemy } from '../enemies.js';
import { gainReinforcement } from '../perks.js';
import { spawnPoint } from '../spawn.js';

const walking = (world) => world.bigEnemies.filter((e) => !e.dead && ENEMIES[e.type].boss);
/** Every boss that stands on the field. */
export const bosses = (world) => walking(world).filter((e) => !e.abroad);

/** One still stands, is on its way or will come: on the last night all of them have to fall. */
export const bossesDue = (world) => walking(world).length > 0 || (!!world.giant && world.giant.state !== 'gone')
  || world.mission.events.some((ev) => !ev.done && ENEMIES[ev.spawn]?.boss);

/** The music and the camera of the whole game follow world.boss: a giant before any other, and the next one when it falls. */
function follow(world) {
  const all = bosses(world), kept = world.boss && !world.boss.dead ? world.boss : null;
  world.boss = all.find((e) => e.type === GIANT.enemy) ?? kept ?? all[0] ?? world.boss; // the last one stays there when it has fallen
}

const best = (list, by) => list.reduce((a, b) => (by(b) > by(a) ? b : a));

/** The boss the player fights: the one they hit last (BOSS_FOE), before any hit the nearest, null without one. shown: the answer before this one. */
export function foeOf(world, shown) {
  const all = bosses(world), p = world.player;
  if (!all.length) return null;
  const last = best(all, (e) => e.foughtAt);
  if (last.foughtAt === -Infinity) return best(all, (e) => -dist2(e.x, e.y, p.x, p.y));
  return all.includes(shown) && last.foughtAt - shown.foughtAt <= BOSS_FOE.hold ? shown : last;
}

/** Places for `count` of them on every side of the player, the first where the map has one for a boss, unless the player is there. */
function places(world, count) {
  const p = world.player, spot = spawnPoint(world, 'bossSpawn'), a = Math.atan2(spot[1] - p.y, spot[0] - p.x);
  const clear = dist(...spot, p.x, p.y) > BOSS_GROUP.line.dist[0];
  return Array.from({ length: count }, (_, k) => (k === 0 && clear ? spot : spawnPoint(world, 'front', BOSS_GROUP, a + (k / count) * TAU)));
}

/** `count` of them walk in at once. Emits one `bossArrive {x, y (the first), enemy, spots [[x, y]]}`. */
export function bringBosses(world, type, count = 1) {
  const spots = places(world, count), [[x, y]] = spots;
  for (const spot of spots) spawnEnemy(world, type, ...spot);
  follow(world);
  world.events.emit('bossArrive', { x, y, enemy: type, spots });
}

/** Every step: those who have crossed the border are on the field, and each that has fallen pays (`spoils` of the mission). */
export function updateBosses(world) {
  const { stats, mission } = world;
  if (mission.spoils && stats.bosses > stats.bossesPaid) gainReinforcement(world, mission.spoils * (stats.bosses - stats.bossesPaid));
  stats.bossesPaid = stats.bosses;
  for (const e of world.bigEnemies) if (e.abroad && world.inArena(e.x, e.y)) e.abroad = false;
  follow(world);
}

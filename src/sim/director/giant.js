// The giant's visits: when it comes (GIANT.when; free play rolls for it), the valley it walks in through from beyond the horizon, and the
// strikes it calls on its way (enemies/volleys.js). How it fights is in enemies/giant.js.
import { ENEMIES, GIANT } from '../../config/index.js';
import { clamp, dist, dist2 } from '../../core/math.js';
import { createRng } from '../../core/rng.js';
import { createVolleys, spawnEnemy, updateVolleys } from '../enemies.js';
import { borderPoint } from '../spawn.js';
import { bosses, bringBosses } from './bosses.js';
import { dawnAt } from './horde.js';

const SEED_SALT = 0x6a17, NIGHT_SALT = 7919;

/** Does the campaign's seed let it come tonight? */
const comes = (chance, night, seed) => chance >= 1 || (Number.isInteger(night) ? seed !== undefined && createRng(seed ^ SEED_SALT ^ (night * NIGHT_SALT)).next() < chance : null);

/**
 * world.giant: {state 'waiting' | 'coming' (seen, beyond the border) | 'here' | 'gone', t: when it is next looked at, enemy: the machine
 * once it can be seen, volleys, escort (GIANT.when) and how many `more` of it still follow, `nextMore` when} or null. forced: true / false decides for the seed.
 */
export function setupGiant(world, seed, forced) {
  const free = !!world.endless, plan = GIANT.when[world.missionId] ?? GIANT.called;
  if (forced === false) return;
  if (!free && !(forced ?? comes(plan.chance, world.missionId, seed) ?? world.rng.chance(plan.chance))) return;
  world.giant = {
    state: 'waiting', t: plan.walls ? Infinity : free && !forced ? GIANT.free.first : world.rng.range(...plan.at), chance: GIANT.free.chance, again: plan.again, enemy: null, volleys: null,
    escort: plan.escort, more: plan.escort?.more ?? 0, nextMore: 0,
  };
}

/** `n` walls of the swarm's have fallen: is that what it waited for? */
export function rouseGiant(world, n) {
  const g = world.giant, plan = GIANT.when[world.missionId];
  if (g?.state === 'waiting' && plan.walls === n) g.t = world.time + world.rng.range(...plan.at);
}

/** A boss is on the field, or the giant is on its way: no room for another. */
export const bossAround = (world) => (!!world.boss && !world.boss.dead) || world.giant?.state === 'coming';

/** Free play: does it come now? Each no makes the next one likelier. */
function rollFree(world, g) {
  if (world.rng.chance(g.chance)) return true;
  g.chance += GIANT.free.step;
  g.t = world.time + GIANT.free.every;
  return false;
}

/** The mouth of its valley {x, y, dx, dy (outward)}: where the swarm comes from on a map with walls, elsewhere any that is far enough off. */
function pickWay(world) {
  const p = world.player, { w, h } = world.arena, passes = world.map.passes ?? [];
  if (passes.length && world.heads) {
    const [x, y] = world.heads[world.heads.length >> 1];
    return passes.reduce((a, b) => (dist2(b.x, b.y, x, y) < dist2(a.x, a.y, x, y) ? b : a));
  }
  const far = passes.filter((q) => dist(q.x, q.y, p.x, p.y) > GIANT.way.minDist);
  if (far.length) return world.rng.pick(far);
  let spot = borderPoint(world);
  for (let i = 0; i < 20 && dist(...spot, p.x, p.y) < GIANT.way.minDist; i++) spot = borderPoint(world);
  const [x, y] = spot, sides = [[x, -1, 0], [w - x, 1, 0], [y, 0, -1], [h - y, 0, 1]];
  const [, dx, dy] = sides.reduce((a, b) => (b[0] < a[0] ? b : a));
  return { x, y, dx, dy };
}

/** How far beyond the border it has to stand to be GIANT.way.seen from the player. */
function farOut(p, { x, y, dx, dy }) {
  const ex = x - p.x, ey = y - p.y, along = ex * dx + ey * dy, { seen, out } = GIANT.way;
  return clamp(Math.sqrt(Math.max(0, along * along - ex * ex - ey * ey + seen * seen)) - along, ...out);
}

/** s until the giant that is walking in crosses the border, or null while none is. */
export function giantDueIn(world) {
  const g = world.giant, { w, h } = world.arena;
  if (g?.state !== 'coming' || g.enemy.dead) return null;
  const { x, y, facing } = g.enemy, dx = Math.cos(facing), dy = Math.sin(facing);
  const way = Math.max(x < 0 ? -x / dx : x > w ? (w - x) / dx : 0, y < 0 ? -y / dy : y > h ? (h - y) / dy : 0);
  return way / (ENEMIES[GIANT.enemy].speed * GIANT.way.pace);
}

/** Its escort walks in with it, spread out ahead of it. */
function sendEscort(world, { enemy: { x, y, facing }, escort: { type, count, ahead, apart } }) {
  const c = Math.cos(facing), s = Math.sin(facing);
  for (let k = 0; k < count; k++) {
    const side = (k - (count - 1) / 2) * apart;
    spawnEnemy(world, type, x + c * ahead - s * side, y + s * ahead + c * side, { abroad: true }).facing = facing;
  }
}

/** While it stands others of their kind answer it, one at a time. */
function callMore(world, g) {
  const { type, every, most } = g.escort;
  if (g.more <= 0 || world.time < g.nextMore) return;
  g.nextMore = world.time + every;
  if (bosses(world).filter((e) => e.type === type).length >= most) return;
  g.more--;
  bringBosses(world, type);
}

/** It shows on the horizon and sets off. */
function appear(world, g) {
  const p = world.player, way = pickWay(world), out = farOut(p, way), x = way.x + way.dx * out, y = way.y + way.dy * out;
  g.enemy = spawnEnemy(world, GIANT.enemy, x, y, { abroad: true });
  g.enemy.facing = Math.atan2(-way.dy, -way.dx);
  if (g.escort) sendEscort(world, g);
  g.state = 'coming';
  g.volleys = createVolleys();
  world.events.emit('titanWarn', { x, y, a: Math.atan2(y - p.y, x - p.x), t: out / (ENEMIES[GIANT.enemy].speed * GIANT.way.pace) });
}

/** It has crossed the border. */
function enter(world, g) {
  const { x, y, type } = g.enemy;
  g.state = 'here';
  g.nextMore = world.time + (g.escort?.every ?? 0);
  world.events.emit('bossArrive', { x, y, enemy: type, spots: [[x, y]] });
}

/** It has fallen: free play goes on rolling for the next, a night may have one more on its list. */
function gone(world, g) {
  g.enemy = g.volleys = null;
  g.chance = GIANT.free.chance;
  if (world.endless) Object.assign(g, { state: 'waiting', t: world.time + GIANT.free.rest });
  else if (g.again && world.rng.chance(g.again.chance)) Object.assign(g, { state: 'waiting', t: world.time + g.again.rest, again: null });
  else g.state = 'gone';
}

function wait(world, g) {
  if (world.time < g.t) return;
  if (dawnAt(world) - world.time < GIANT.lastCall) g.state = 'gone';
  else if (g.escort ? bosses(world).length > g.escort.after : (bossAround(world) && !world.breach) || world.horde) g.t = world.time + GIANT.retry; // one big thing at a time, but at the swarm's own walls and in a night of many
  else if (!world.endless || rollFree(world, g)) appear(world, g);
}

/** Every step of the night. calm: a line is being given up, and nothing is lobbed at those who run. */
export function updateGiant(world, dt, calm) {
  const g = world.giant;
  if (!g || g.state === 'gone') return;
  if (g.state === 'waiting') return wait(world, g);
  const e = g.enemy;
  if (e.dead) return gone(world, g);
  if (g.state === 'coming' && !e.abroad) enter(world, g);
  if (g.state === 'here' && g.escort) callMore(world, g);
  if (!calm) updateVolleys(world, g.volleys, e, dt);
}

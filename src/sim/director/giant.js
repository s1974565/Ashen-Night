// The giant's visits: when it comes (GIANT.when; free play rolls for it), the valley it walks in through from beyond the horizon, and the
// strikes it calls on its way (enemies/volleys.js). Nobody speaks of it, nothing marks it and it fires at nobody before the player has it in view (sight.js). How it fights is in enemies/giant.js.
import { ENEMIES, GIANT, SIGHT } from '../../config/index.js';
import { scaled } from '../../core/heads.js';
import { angleDiff, clamp, dist } from '../../core/math.js';
import { NIGHT_SALT } from '../../core/nights.js';
import { createRng } from '../../core/rng.js';
import { breakOut, createVolleys, setState, spawnEnemy, sunkOf, updateVolleys, wake } from '../enemies.js';
import { addHazard } from '../hazards.js';
import { inView } from '../sight.js';
import { heightAt } from '../terrain.js';
import { wayIn } from '../tide.js';
import { setOff, walkIn, walking } from './bosses.js';
import { dawnAt } from './horde.js';
import { pickWay, pickWays } from './ways.js';

const SEED_SALT = 0x6a17;
const { shows: LYING, down: DOWN } = GIANT.lair;

/** Does the campaign's seed let it come tonight? */
const comes = (chance, night, seed) => chance >= 1 || (Number.isInteger(night) ? seed !== undefined && createRng(seed ^ SEED_SALT ^ (night * NIGHT_SALT)).next() < chance : null);

/**
 * world.giant: {state 'waiting' | 'coming' (seen, beyond the border) | 'here' | 'gone', t: when it is next looked at, enemy: the machine
 * once it is on its way, bed (where it is about to get up close by, or null; undefined: not looked for yet), asleep (the machine that lies on the mountains and is to get up, map.anchors.lair, or null), told (world.time when the player had it in view, Infinity before), looks (when that is asked again), named (it has been
 * announced as being on the field), volleys, chance, again (GIANT.when)} or null. forced: true / false decides for the seed.
 */
export function setupGiant(world, seed, forced) {
  const free = !!world.endless, plan = GIANT.when[world.missionId] ?? GIANT.called;
  if (forced === false) return;
  if (!free && !(forced ?? comes(plan.chance, world.missionId, seed) ?? world.rng.chance(plan.chance))) return;
  world.giant = {
    state: 'waiting', t: plan.walls || plan.stage ? Infinity : free && !forced ? GIANT.free.first : world.rng.range(...plan.at), chance: GIANT.free.chance, again: plan.again, enemy: null, asleep: plan.lies ? layDown(world) : null, told: Infinity, looks: 0, named: false, both: false, volleys: null,
  };
}

/** How long the way is from `from` through all of these places. */
const longOf = (from, way) => way.reduce((sum, at, i) => sum + dist(...(i ? way[i - 1] : [from.x, from.y]), ...at), 0);

/** Up on the mountains, to be seen all night. */
function layDown(world) {
  const way = pickWay(world), at = world.map.anchors.lair, e = spawnEnemy(world, GIANT.enemy, at.x, at.y, { abroad: true, asleep: true });
  const road = [[way.x + way.dx * DOWN, way.y + way.dy * DOWN], [way.x - way.dx * 60, way.y - way.dy * 60]], { walk } = GIANT.when[world.missionId];
  return Object.assign(e, { facing: at.facing, prowl: { way: road, pace: walk ? longOf(at, road) / (walk * ENEMIES[GIANT.enemy].speed) : GIANT.way.pace } });
}

/** So many of the swarm's walls have fallen, or a stage of the last night has begun: is that what it waited for? */
export function rouseGiant(world, sign) {
  const g = world.giant, plan = GIANT.when[world.missionId];
  if (g?.state === 'waiting' && (plan.walls ?? plan.stage) === sign) g.t = world.time + world.rng.range(...plan.at);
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

/** How far beyond the border it has to stand to be GIANT.way.seen from the player. */
function farOut(p, { x, y, dx, dy }) {
  const ex = x - p.x, ey = y - p.y, along = ex * dx + ey * dy, { seen, out } = GIANT.way;
  return clamp(Math.sqrt(Math.max(0, along * along - ex * ex - ey * ey + seen * seen)) - along, ...out);
}

/** The giant that is walking in from beyond the border, or null while none is, or the player has not seen it yet. */
export const giantAfar = ({ giant: g }) => (g?.state === 'coming' && g.told < Infinity && !g.enemy.dead ? g.enemy : null);
/** From the moment one is about to come until the last of them has fallen. */
export const giantsAbout = (world) => (world.giant?.state === 'waiting' && world.giant.t < Infinity) || walking(world).some((e) => e.type === GIANT.enemy);

/** It gets up where it lay, climbs down into the valley and comes. */
function climbDown(world, g) {
  g.enemy = wake(world, g.asleep);
  g.enemy.cds.beam = 0; // the first thing it does up there
  g.asleep = null;
  const { rises: t } = GIANT.when[world.missionId], { x, y } = g.enemy;
  setState(g.enemy, 'rise', t);
  world.events.emit('giantRises', { x, y, t });
}

/** Where one gets up close by, the base between it and the player's side (GIANT.beside): [x, y], on ground that it can walk, or null. */
function pickBed(world) {
  const { base: [least, most], rough, clear } = GIANT.beside, { arena: { w }, player, allies, breach: { base, lines }, map } = world, R = ENEMIES[GIANT.enemy].radius, from = Math.atan2(base.y - lines.at(-1).y, base.x - lines.at(-1).gates[0].x);
  let bed = null, bad = Infinity;
  for (let x = R; x <= w - R; x += 60) for (let y = 60; y < base.y; y += 60) {
    const off = dist(x, y, base.x, base.y), aside = Math.abs(angleDiff(from, Math.atan2(y - base.y, x - base.x))) * off;
    if (off < least || off > most || !world.nav.wide.open(x, y)) continue;
    const under = [[0, 0], [R, 0], [-R, 0], [0, R], [0, -R]].map(([dx, dy]) => heightAt(map, x + dx, y + dy)), uneven = Math.max(...under) - Math.min(...under);
    if (uneven > rough) continue;
    const badness = aside + uneven + 60 * [player, ...allies].reduce((n, a) => n + (!a.dead && dist(a.x, a.y, x, y) < clear), 0);
    if (badness < bad) [bed, bad] = [[x, y], badness];
  }
  return bed;
}

/** The ground trembles where one is about to get up close by, and whoever of the player's side stands there walks off. Emits `giantStir {t: s until then, x, y}`. */
function trembleAt(world, g) {
  g.bed = pickBed(world);
  if (!g.bed) return;
  const [x, y] = g.bed, t = Math.max(0, g.t - world.time);
  addHazard(world, { kind: 'circle', x, y, r: ENEMIES[GIANT.enemy].radius, t, damage: 0, visualOnly: true, source: 'burrow' });
  world.events.emit('giantStir', { t, x, y });
}

/** Out of the ground right there. */
function burstOut(world, g, [x, y]) {
  const { rises } = GIANT.when[world.missionId], p = world.player;
  g.enemy = breakOut(world, GIANT.enemy, { x, y }, rises, { facing: Math.atan2(p.y - y, p.x - x) });
}

/** Through its valley, a little later whoever comes with it: through the next one, or where there is none beside it. first: so many of them are there already. */
function strideIn(world, g, first = 0) {
  const { apart, behind, later } = GIANT.way, { lies, rises, count = 1 } = GIANT.when[world.missionId] ?? {}, ways = pickWays(world, count);
  for (let k = first; k < count; k++) {
    const way = ways[k % ways.length], row = Math.ceil((count - (k % ways.length)) / ways.length), place = Math.floor(k / ways.length);
    const out = farOut(world.player, way) + place * behind, beside = (place - (row - 1) / 2) * apart;
    const at = { x: way.x + way.dx * out - way.dy * beside, y: way.y + way.dy * out + way.dx * beside, abroad: true }, facing = Math.atan2(-way.dy, -way.dx);
    const e = rises && !lies ? breakOut(world, GIANT.enemy, at, rises + k * later, { facing }) : Object.assign(spawnEnemy(world, GIANT.enemy, at.x, at.y, { abroad: true }), { facing });
    if (!k) g.enemy = e;
  }
}

/** Over the plain, `count` of them side by side in the middle of the colossi that come with them. */
function wadeIn(world, g) {
  const { count = 1, around: beside = 0 } = GIANT.when[world.missionId] ?? {}, around = scaled(beside, world.swarm), spots = wayIn(world, count + around, 'assault'), first = around >> 1;
  const row = spots.splice(first, count).map((spot) => setOff(world, GIANT.enemy, spot));
  if (spots.length) walkIn(world, 'colossus', spots, 'assault');
  [g.enemy] = row;
}

/** It sets off. */
function appear(world, g) {
  if (world.tide) wadeIn(world, g);
  else if (g.asleep) climbDown(world, g);
  else if (g.bed) {
    burstOut(world, g, g.bed);
    strideIn(world, g, 1);
  }
  else strideIn(world, g);
  Object.assign(g, { state: g.enemy.abroad ? 'coming' : 'here', bed: null, told: Infinity, looks: 0, named: false, volleys: createVolleys() });
}

/** Has the player so much of giant e in view that it can be spoken of? Not before it is out of the ground as far as one that lies there. */
function shows(world, e) {
  const { height, radius } = ENEMIES[GIANT.enemy], out = 1 - sunkOf(e);
  return out >= LYING && inView(world, e.x, e.y, height * out, radius);
}

/** The player has it before their eyes for the first time: now it is spoken of, and marked. Emits `titanWarn {x, y}`. */
function sight(world, g) {
  const { x, y } = g.enemy, p = world.player;
  if (world.time < g.looks) return;
  g.looks = world.time + SIGHT.every;
  if (p.mode === 'dropping' || !shows(world, g.enemy)) return;
  g.told = world.time;
  world.events.emit('titanWarn', { x, y });
}

/** One got up close by and is spoken of: a while later the player sees the other come from afar. Emits `titanAgain {x, y}`, once. */
function sightOther(world, g) {
  if (g.both || world.time < Math.max(g.looks, g.told + SIGHT.other)) return;
  g.looks = world.time + SIGHT.every;
  const e = walking(world).find((o) => o.type === GIANT.enemy && o !== g.enemy);
  if (!e || !shows(world, e)) return;
  g.both = true;
  world.events.emit('titanAgain', { x: e.x, y: e.y });
}

/** It is on the field, and has been seen for a moment. */
function name(world, g) {
  const { x, y, type } = g.enemy;
  g.named = true;
  world.events.emit('bossArrive', { x, y, enemy: type, spots: [[x, y]] });
}

/** It has fallen: free play goes on rolling for the next, a night may have one more on its list. */
function gone(world, g) {
  const heir = walking(world).find((e) => e.type === GIANT.enemy);
  if (heir) return Object.assign(g, { enemy: heir, state: heir.abroad ? 'coming' : 'here' }); // one that came with it takes over
  g.enemy = g.volleys = null;
  g.chance = GIANT.free.chance;
  if (world.endless) Object.assign(g, { state: 'waiting', t: world.time + GIANT.free.rest });
  else if (g.again && world.rng.chance(g.again.chance)) Object.assign(g, { state: 'waiting', t: world.time + g.again.rest, again: null });
  else g.state = 'gone';
}

function wait(world, g) {
  const plan = GIANT.when[world.missionId];
  if (plan?.close && g.bed === undefined && world.time >= g.t - GIANT.beside.stir) trembleAt(world, g);
  if (plan?.stir && !g.stirred && world.time >= g.t - plan.stir) stir(world, g, plan.stir);
  if (world.time < g.t) return;
  if (plan?.owed) appear(world, g);
  else if (dawnAt(world) - world.time < GIANT.lastCall) g.state = 'gone';
  else if ((bossAround(world) && !world.breach && !world.tide) || world.horde) g.t = world.time + GIANT.retry; // one big thing at a time, but at the swarm's own walls and in a night of many
  else if (!world.endless || rollFree(world, g)) appear(world, g);
}

/** The ground trembles before one gets up out there. Emits `giantStir {t: s until then}`. */
function stir(world, g, t) {
  g.stirred = true;
  world.events.emit('giantStir', { t });
}

/** There is no dawn before it has come and fallen. */
export const isOwed = ({ giant: g, missionId }) => !!g && g.state !== 'gone' && !!GIANT.when[missionId]?.owed;
/** What the night was about has fallen: nobody new sets off. */
export const isPaid = ({ giant: g, missionId }) => g?.state === 'gone' && !!GIANT.when[missionId]?.owed;
/** Share of the night's stream that still sets off while it is out there. */
export const escortOf = ({ giant: g, missionId, difficulty }) => (g?.enemy && !g.enemy.dead ? GIANT.when[missionId]?.escort?.[difficulty] ?? 1 : 1);

/** Every step of the night. calm: a line is being given up, and nothing is lobbed at those who run. */
export function updateGiant(world, dt, calm) {
  const g = world.giant;
  if (!g || g.state === 'gone') return;
  if (g.state === 'waiting') return wait(world, g);
  const e = g.enemy;
  if (e.dead) return gone(world, g);
  if (g.state === 'coming' && !e.abroad) {
    g.state = 'here';
    e.prowl = null;
  }
  if (g.told === Infinity) return sight(world, g);
  if (GIANT.when[world.missionId]?.close) sightOther(world, g);
  if (g.state === 'here' && !g.named && world.time > g.told + SIGHT.gap) name(world, g);
  if (!calm && !world.rising.includes(e)) updateVolleys(world, g.volleys, e, dt);
}

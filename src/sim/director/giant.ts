import type { Point } from '../../core/math.ts';
import type { Enemy, Pair, World } from '../types.ts';
import type { Giant } from './types.ts';
// The giant's visits: when it comes (GIANT.when; free play rolls for it), the valley it walks in through from beyond the horizon, and the
// strikes it calls on its way (enemies/volleys.ts). Nobody speaks of it, nothing marks it and it fires at nobody before the player has it in view (sight.ts). How it fights is in enemies/heavies.ts.
import { ENEMIES, GIANT, SIGHT } from '../../config/index.ts';
import { scaled } from '../../core/battle/heads.ts';
import { angleDiff, clamp, dist } from '../../core/math.ts';
import { NIGHT_SALT } from '../../core/campaign/progress.ts';
import { createRng } from '../../core/rng.ts';
import { breakOut, createVolleys, setState, spawnEnemy, sunkOf, updateVolleys, wake } from '../enemies.ts';
import { addHazard } from '../hazards.ts';
import { inView } from '../sight.ts';
import { heightAt } from '../terrain.ts';
import { wayIn } from '../tide.ts';
import { setOff, walkIn, walking } from './bosses.ts';
import { dawnAt } from './horde.ts';
import { pickWay, pickWays } from './ways.ts';

const SEED_SALT = 0x6a17;
const { shows: LYING, down: DOWN } = GIANT.lair;

/** Does the campaign's seed let it come tonight? */
function comes(chance: number, night: World['missionId'], seed: number | undefined) {
  if (chance >= 1) return true;
  if (typeof night !== 'number' || !Number.isInteger(night)) return null;
  return seed !== undefined && createRng(seed ^ SEED_SALT ^ (night * NIGHT_SALT)).next() < chance;
}

/**
 * world.giant: {state 'waiting' | 'coming' (seen, beyond the border) | 'here' | 'gone', t: when it is next looked at, enemy: the machine
 * once it is on its way, bed (where it is about to get up close by, or null; undefined: not looked for yet), asleep (the machine that lies on the mountains and is to get up, map.anchors.lair, or null), told (world.time when the player had it in view, Infinity before), looks (when that is asked again), named (it has been
 * announced as being on the field), volleys, chance, again (GIANT.when)} or null. forced: true / false decides for the seed.
 */
export function setupGiant(world: World, seed: number | undefined, forced?: boolean) {
  const free = !!world.endless, plan = GIANT.when[world.missionId] ?? GIANT.called;
  if (forced === false) return;
  if (!free && !(forced ?? comes(plan.chance, world.missionId, seed) ?? world.rng.chance(plan.chance))) return;
  world.giant = {
    state: 'waiting', t: plan.walls || plan.stage ? Infinity : free && !forced ? GIANT.free.first : world.rng.range(...plan.at), chance: GIANT.free.chance, again: plan.again, enemy: null, asleep: plan.lies ? layDown(world) : null, told: Infinity, looks: 0, named: false, both: false, volleys: null,
  };
}

/** How long the way is from `from` through all of these places. */
function longOf(from: Point, way: Pair[]) {
  const start: Pair = [from.x, from.y];
  return way.reduce((sum, at, index) => sum + dist(...(index ? way[index - 1] : start), ...at), 0);
}

/** Up on the mountains, to be seen all night. */
function layDown(world: World) {
  const way = pickWay(world);
  const at = world.map.anchors.lair;
  if (!at) throw new Error('Missing lair for sleeping giant');
  const enemy = spawnEnemy(world, GIANT.enemy, at.x, at.y, { abroad: true, asleep: true });
  const road: Pair[] = [[way.x + way.dx * DOWN, way.y + way.dy * DOWN], [way.x - way.dx * 60, way.y - way.dy * 60]], { walk } = GIANT.when[world.missionId];
  return Object.assign(enemy, { facing: at.facing, prowl: { way: road, pace: walk ? longOf(at, road) / (walk * ENEMIES[GIANT.enemy].speed) : GIANT.way.pace } });
}

/** So many of the swarm's walls have fallen, or a stage of the last night has begun: is that what it waited for? */
export function rouseGiant(world: World, sign: number | string) {
  const giant = world.giant, plan = GIANT.when[world.missionId];
  if (giant?.state === 'waiting' && (plan.walls ?? plan.stage) === sign) giant.t = world.time + world.rng.range(...plan.at);
}

/** A boss is on the field, or the giant is on its way: no room for another. */
export const bossAround = (world: World) => (!!world.boss && !world.boss.dead) || world.giant?.state === 'coming';

/** Free play: does it come now? Each no makes the next one likelier. */
function rollFree(world: World, giant: Giant) {
  if (world.rng.chance(giant.chance)) return true;
  giant.chance += GIANT.free.step;
  giant.t = world.time + GIANT.free.every;
  return false;
}

/** How far beyond the border it has to stand to be GIANT.way.seen from the player. */
function farOut(point: Point, { x: positionX, y: positionY, dx, dy }: Point & { dx: number, dy: number }) {
  const ex = positionX - point.x, ey = positionY - point.y, along = ex * dx + ey * dy, { seen, out } = GIANT.way;
  return clamp(Math.sqrt(Math.max(0, along * along - ex * ex - ey * ey + seen * seen)) - along, ...out);
}

/** The giant that is walking in from beyond the border, or null while none is, or the player has not seen it yet. */
export const giantAfar = ({ giant }: World) => (giant?.state === 'coming' && giant.told < Infinity && giant.enemy && !giant.enemy.dead ? giant.enemy : null);

/** It gets up where it lay, climbs down into the valley and comes. */
function climbDown(world: World, giant: Giant, asleep: Enemy) {
  giant.enemy = wake(world, asleep);
  if (!giant.enemy.cds) throw new Error('Missing beam cooldown');
  giant.enemy.cds.beam = 0; // the first thing it does up there
  giant.asleep = null;
  const { rises: time } = GIANT.when[world.missionId], { x: positionX, y: positionY } = giant.enemy;
  if (time === undefined) throw new Error('Missing giant rise time');
  setState(giant.enemy, 'rise', time);
  world.events.emit('giantRises', { x: positionX, y: positionY, t: time });
}

/** Where one gets up close by, the base between it and the player's side (GIANT.beside): [x, y], on ground that it can walk, or null. */
function pickBed(world: World) {
  const { base: [least, most], rough, clear } = GIANT.beside;
  const { arena: { w: width }, player, allies, map, breach } = world;
  if (!breach) return null;
  const { base, lines } = breach;
  const last = lines[lines.length - 1];
  const radius = ENEMIES[GIANT.enemy].radius;
  const clearance = Math.max(least, (base.shield?.r ?? 0) + radius);
  const from = Math.atan2(base.y - last.y, base.x - last.gates[0].x);
  const offsets = [[0, 0], [radius, 0], [-radius, 0], [0, radius], [0, -radius]];
  const friends = [player, ...allies];
  let bed: Pair | null = null, bad = Infinity;
  for (let positionX = radius; positionX <= width - radius; positionX += 60) for (let positionY = 60; positionY < base.y; positionY += 60) {
    const off = dist(positionX, positionY, base.x, base.y), aside = Math.abs(angleDiff(from, Math.atan2(positionY - base.y, positionX - base.x))) * off;
    if (off < clearance || off > most || !world.nav.wide.open(positionX, positionY)) continue;
    const under = offsets.map(([dx, dy]) => heightAt(map, positionX + dx, positionY + dy));
    const uneven = Math.max(...under) - Math.min(...under);
    if (uneven > rough) continue;
    let nearby = 0;
    for (const friend of friends) {
      if ('dead' in friend && friend.dead) continue;
      if (dist(friend.x, friend.y, positionX, positionY) < clear) nearby++;
    }
    const badness = aside + uneven + 60 * nearby;
    if (badness < bad) [bed, bad] = [[positionX, positionY], badness];
  }
  return bed;
}

/** The ground trembles where one is about to get up close by, and whoever of the player's side stands there walks off. Emits `giantStir {t: s until then, x, y}`. */
function trembleAt(world: World, giant: Giant) {
  giant.bed = pickBed(world);
  if (!giant.bed) return;
  const [positionX, positionY] = giant.bed, time = Math.max(0, giant.t - world.time);
  addHazard(world, { kind: 'circle', x: positionX, y: positionY, r: ENEMIES[GIANT.enemy].radius, t: time, damage: 0, visualOnly: true, source: 'burrow' });
  world.events.emit('giantStir', { t: time, x: positionX, y: positionY });
}

/** Out of the ground right there. */
function burstOut(world: World, giant: Giant, [positionX, positionY]: Pair) {
  const { rises } = GIANT.when[world.missionId], player = world.player;
  if (rises === undefined) throw new Error('Missing giant rise time');
  giant.enemy = breakOut(world, GIANT.enemy, { x: positionX, y: positionY }, rises, { facing: Math.atan2(player.y - positionY, player.x - positionX) });
}

function throughPass(world: World, way: ReturnType<typeof pickWay>, delay = 0, back = 0, beside = 0) {
  const { lies, rises } = GIANT.when[world.missionId] ?? {}, out = farOut(world.player, way) + back;
  const at = { x: way.x + way.dx * out - way.dy * beside, y: way.y + way.dy * out + way.dx * beside, abroad: true }, facing = Math.atan2(-way.dy, -way.dx);
  return rises && !lies ? breakOut(world, GIANT.enemy, at, rises + delay, { facing }) : Object.assign(spawnEnemy(world, GIANT.enemy, at.x, at.y, { abroad: true }), { facing });
}

function strideIn(world: World, giant: Giant) {
  const { apart, behind, later } = GIANT.way, { count = 1 } = GIANT.when[world.missionId] ?? {}, ways = pickWays(world, count);
  for (let slot = 0; slot < count; slot++) {
    const way = ways[slot % ways.length], row = Math.ceil((count - (slot % ways.length)) / ways.length), place = Math.floor(slot / ways.length);
    const enemy = throughPass(world, way, slot * later, place * behind, (place - (row - 1) / 2) * apart);
    if (!slot) giant.enemy = enemy;
  }
}

/** Over the plain, `count` of them side by side in the middle of the colossi that come with them. */
function wadeIn(world: World, giant: Giant) {
  const { count = 1, around: beside = 0 } = GIANT.when[world.missionId] ?? {}, around = scaled(beside, world.swarm), spots = wayIn(world, count + around, 'assault'), first = around >> 1;
  const row = spots.splice(first, count).map((spot) => setOff(world, GIANT.enemy, spot));
  if (spots.length) walkIn(world, 'colossus', spots, 'assault');
  [giant.enemy] = row;
}

/** It sets off. */
function appear(world: World, giant: Giant) {
  if (world.tide) wadeIn(world, giant);
  else if (giant.asleep) climbDown(world, giant, giant.asleep);
  else if (giant.bed) {
    burstOut(world, giant, giant.bed);
    const [left, right] = pickWays(world, 2).sort((a, b) => a.x - b.x);
    giant.flank = { left: throughPass(world, left, GIANT.way.later), right, due: Infinity };
  } else strideIn(world, giant);
  followGiant(giant);
}

function followGiant(giant: Giant) {
  if (!giant.enemy) throw new Error('No giant entered the field');
  Object.assign(giant, { state: giant.enemy.abroad ? 'coming' : 'here', bed: null, told: Infinity, looks: 0, named: false, volleys: createVolleys() });
}

/** Has the player so much of giant e in view that it can be spoken of? Not before it is out of the ground as far as one that lies there. */
function shows(world: World, enemy: Enemy) {
  const { height, radius } = ENEMIES[GIANT.enemy], out = 1 - sunkOf(enemy);
  return out >= LYING && inView(world, enemy.x, enemy.y, height * out, radius);
}

/** The player has it before their eyes for the first time: now it is spoken of, and marked. Emits `titanWarn {x, y}`. */
function sight(world: World, giant: Giant, enemy: Enemy) {
  const { x: positionX, y: positionY } = enemy, player = world.player;
  if (world.time < giant.looks) return;
  giant.looks = world.time + SIGHT.every;
  if (player.mode === 'dropping' || !shows(world, enemy)) return;
  giant.told = world.time;
  world.events.emit('titanWarn', { x: positionX, y: positionY });
}

/** One got up close by and is spoken of: a while later the player sees the other come from afar. Emits `titanAgain {x, y}`, once. */
function sightOther(world: World, giant: Giant) {
  if (giant.both || world.time < Math.max(giant.looks, giant.told + SIGHT.other)) return;
  giant.looks = world.time + SIGHT.every;
  const enemy = walking(world).find((enemy) => enemy.type === GIANT.enemy && enemy !== giant.enemy);
  if (!enemy || !shows(world, enemy)) return;
  giant.both = true;
  world.events.emit('titanAgain', { x: enemy.x, y: enemy.y });
}

/** It is on the field, and has been seen for a moment. */
function name(world: World, giant: Giant, enemy: Enemy) {
  const { x: positionX, y: positionY, type } = enemy;
  giant.named = true;
  world.events.emit('bossArrive', { x: positionX, y: positionY, enemy: type, spots: [[positionX, positionY]] });
}

/** It has fallen: free play goes on rolling for the next, a night may have one more on its list. */
function gone(world: World, giant: Giant) {
  const heir = walking(world).find((enemy) => enemy.type === GIANT.enemy);
  if (heir) return Object.assign(giant, { enemy: heir, state: heir.abroad ? 'coming' : 'here' }); // one that came with it takes over
  giant.enemy = giant.volleys = null;
  if (giant.flank) return;
  giant.chance = GIANT.free.chance;
  if (world.endless) Object.assign(giant, { state: 'waiting', t: world.time + GIANT.free.rest });
  else if (giant.again && world.rng.chance(giant.again.chance)) Object.assign(giant, { state: 'waiting', t: world.time + giant.again.rest, again: null });
  else giant.state = 'gone';
}

function wait(world: World, giant: Giant) {
  const plan = GIANT.when[world.missionId];
  if (plan?.close && giant.bed === undefined && world.time >= giant.t - GIANT.beside.stir) trembleAt(world, giant);
  if (plan?.stir && !giant.stirred && world.time >= giant.t - plan.stir) stir(world, giant, plan.stir);
  if (world.time < giant.t) return;
  if (plan?.owed) appear(world, giant);
  else if (dawnAt(world) - world.time < GIANT.lastCall) giant.state = 'gone';
  else if ((bossAround(world) && !world.breach && !world.tide) || world.horde) giant.t = world.time + GIANT.retry; // one big thing at a time, but at the swarm's own walls and in a night of many
  else if (!world.endless || rollFree(world, giant)) appear(world, giant);
}

/** The ground trembles before one gets up out there. Emits `giantStir {t: s until then}`. */
function stir(world: World, giant: Giant, time: number) {
  giant.stirred = true;
  world.events.emit('giantStir', { t: time });
}

/** There is no dawn before it has come and fallen. */
export const isOwed = ({ giant, missionId }: World) => !!giant && giant.state !== 'gone' && !!GIANT.when[missionId]?.owed;
/** What the night was about has fallen: nobody new sets off. */
export const isPaid = ({ giant, missionId }: World) => giant?.state === 'gone' && !!GIANT.when[missionId]?.owed;

/** Every step of the night. calm: a line is being given up, and nothing is lobbed at those who run. */
export function updateGiant(world: World, deltaTime: number, calm: boolean) {
  const giant = world.giant;
  if (!giant || giant.state === 'gone') return;
  if (giant.state === 'waiting') return wait(world, giant);
  const flank = giant.flank;
  if (flank) {
    if (flank.due === Infinity && (giant.enemy?.dead || flank.left.dead)) flank.due = world.time + GIANT.beside.afterLoss;
    if (world.time >= flank.due && !world.dawn) {
      const third = throughPass(world, flank.right);
      giant.flank = undefined;
      if (!giant.enemy) {
        giant.enemy = third;
        followGiant(giant);
      }
    }
  }
  const { enemy, volleys } = giant;
  if (!enemy) return;
  if (enemy.dead) return gone(world, giant);
  if (giant.state === 'coming' && !enemy.abroad) {
    giant.state = 'here';
    enemy.prowl = null;
  }
  if (giant.told === Infinity) return sight(world, giant, enemy);
  if (GIANT.when[world.missionId]?.close) sightOther(world, giant);
  if (giant.state === 'here' && !giant.named && world.time > giant.told + SIGHT.gap) name(world, giant, enemy);
  if (!calm && volleys && !world.rising.includes(enemy)) updateVolleys(world, volleys, enemy, deltaTime);
}

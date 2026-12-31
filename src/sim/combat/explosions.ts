import type { PendingBlast, World, BlastSettings, BlastOptions, Topple } from '../types.ts';
import type { Obstacle } from '../terrain.ts';
import type { Point } from '../../core/math.ts';
// Explosions and the map breaking: obstacles chip, collapse, topple onto what stands beside them and (fuel tanks, cars)
// chain-explode after a visible warning, so every big moment has a cause the player saw coming.
import { BASES, FAIRNESS, ENEMIES, DESTRUCTION, EXPLOSION as X, OBSTACLE_RULES } from '../../config/index.ts';
import { fading, verticalGap } from '../../core/battle/falloff.ts';
import { isShaped } from '../../models/figure.ts';
import { dist2, norm, segDist } from '../../core/math.ts';
import { alarmPeople, blastPeople } from '../people.ts';
import { damageObstacles, damageObstacle, feetAt, goesOff, heightAt } from '../terrain.ts';
import { addHazard } from '../hazards.ts';
import { shieldTop, wearShields } from '../shields.ts';
import { nearestOn } from '../../core/world/gate.ts';
import { weakBlast } from './blast.ts';
import { shapeReach, shapeUnder } from './shapes.ts';
import { blastOurs } from './ownfire.ts';
import { blastTide } from './tidal.ts';
import { hitResidents, warnResidents } from '../residents.ts';
import { damageTrains } from './trains.ts';
import { blowShell, damageAlly, damageStructure, hurtPlayer } from './damage.ts';

const CAREFUL = new Set(['ally', 'sentry', 'wing']);
/** Does whoever fired this leave tanks and cars alone that would go off beside the player? Our machines do; the player and the swarm do not. */
const careful = (owner?: string) => owner !== undefined && CAREFUL.has(owner);

/**
 * Area explosion. own: the player called it and it hurts all of their side in full (ownfire.ts). friendly: it came from that side without their call (can hurt the player, capped, and allies).
 * opts: {ap (penetration of a direct hit: it goes off on the body itself, which takes it whole; without one it goes through everything), apBlast (of the blast around it, for whoever stands beside; the same when left out), own, friendly, friendlyFrac (this blast's cap
 * on the player), knock, source, noSelf, spares (it does the machines on that side nothing), hitsStructures, owner and from (kill credit), struck (the machine it went off on, which has had its share)}.
 * blast: damage around it, where that is not what the body it goes off on takes (`damage`).
 * wear: the share of its damage that it wears the shield of a base by (without one BASES.shield.blast of what is around it; none of the swarm's own does); one that lies on a shield bursts up there.
 * fall: how it thins out toward its rim (core/battle/falloff.ts). size: how large it looks and sounds, and the mark it leaves, where that is not its radius.
 * lift sets the visual height. A shell bursting in open air also supplies airburstZ for damage in 3D.
 * Every other explosion also damages the map. spareFuel: it leaves alone what would go off with it, as all does that our side fires or sets down without the player (`careful`).
 */
export function explode(world: World, worldX: number, worldY: number, radius: number, damage: number, opts: BlastOptions = {}) {
  const { airburstZ, round } = opts;
  const knock = opts.knock ?? X.knock, ap = opts.ap ?? Infinity, apBlast = opts.apBlast ?? ap, fall = opts.fall ?? X.fall, fade = fading(fall), blast = opts.blast ?? damage;
  const harm = (distance: number, direct?: boolean) => (direct ? damage : blast * fade(distance, radius)); // to one so far off
  const ours = opts.owner !== DESTRUCTION.envOwner, bySide = !!(opts.friendly || opts.own); // ours: not a tank or a car that nobody fired at
  const shield = ours ? shieldTop(world, worldX, worldY) : 0, lift = Math.max(shield, opts.lift ?? 0), size = opts.size ?? radius;
  const z = airburstZ ?? round?.z ?? heightAt(world.map, worldX, worldY) + lift;
  const pressure = { x: worldX, y: worldY, z, radius, damage: blast, ap: apBlast, fade, round };
  const falling = !round && airburstZ === undefined && opts.lift !== undefined && !shield;
  world.forEnemiesNear(worldX, worldY, radius + X.reach, (enemy) => {
    if (enemy.dead || enemy === opts.struck) return;
    const def = ENEMIES[enemy.type], { radius: body, height } = def, rr = Math.max(radius + body * X.body, body + X.touch);
    const d2 = dist2(enemy.x, enemy.y, worldX, worldY);
    let inRange = d2 <= rr * rr;
    if (!inRange && !def.weak) return;
    const distance = Math.sqrt(d2);
    let gap = distance - body * X.body, direct = distance <= body;
    if (airburstZ !== undefined) {
      const base = feetAt(world.map, enemy.x, enemy.y, height) + (enemy.z || 0);
      gap = Math.hypot(Math.max(0, gap), verticalGap(airburstZ, base, height));
      inRange = inRange && gap <= radius;
      direct = false;
    }
    const onFigure = falling && isShaped(def) && d2 <= shapeReach(enemy) ** 2;
    const under = onFigure || (direct && enemy.slabs) ? shapeUnder(enemy, worldX - enemy.x, worldY - enemy.y) : null;
    const contact = round?.met === enemy ? round.metPart : falling ? under?.part : undefined;
    const charge = contact === 'weak' ? { ...pressure, damage, ap } : pressure;
    const weak = weakBlast(world, enemy, charge, contact, falling ? under?.height : undefined) * (round?.owner === 'player' ? world.critMult : 1);
    if (!inRange && !weak) return;
    const nx = distance > 0.01 ? (enemy.x - worldX) / distance : 0, ny = distance > 0.01 ? (enemy.y - worldY) / distance : 0;
    blowShell(world, enemy, direct ? ap : apBlast, inRange ? harm(gap, direct) : 0, nx, ny, knock, opts.owner,
      { weak, from: opts.from, torn: under?.part === 'torn', playerRound: round?.owner === 'player' });
  });
  if (ours) blastTide(world, worldX, worldY, radius, blast, apBlast, fall, opts.owner ?? 'strike', opts.from, airburstZ);
  if (opts.own) blastOurs(world, worldX, worldY, radius, harm, opts);
  else if (opts.friendly && !opts.noSelf) {
    const player = world.player;
    const pr = radius + player.radius;
    if (dist2(player.x, player.y, worldX, worldY) < pr * pr) {
      const [nx, ny] = norm(player.x - worldX, player.y - worldY);
      hurtPlayer(world, damage, { friendly: true, friendlyFrac: opts.friendlyFrac, kx: nx * X.player.knock, ky: ny * X.player.knock });
    }
  }
  if (bySide) hitResidents(world, worldX, worldY, radius, ours ? 'strike' : 'blast');
  if (opts.friendly && !opts.own && !opts.spares) {
    damageTrains(world, worldX, worldY, radius, damage);
    for (const ally of world.allies) {
      if (ally.dead) continue;
      const d2 = dist2(ally.x, ally.y, worldX, worldY);
      if (d2 < (radius + X.ally.reach) ** 2) {
        const [nx, ny] = norm(ally.x - worldX, ally.y - worldY);
        damageAlly(world, ally, harm(Math.sqrt(d2), d2 <= ally.radius ** 2), { friendly: true, kx: nx * X.ally.knock, ky: ny * X.ally.knock });
      }
    }
  }
  const groundRadius = airburstZ === undefined ? radius : Math.sqrt(Math.max(0, radius ** 2 - (opts.lift ?? 0) ** 2));
  const shoulderRocket = round?.rocket && round.owner === 'player';
  if (groundRadius > 0 && !shoulderRocket) blastPeople(world, worldX, worldY, groundRadius, bySide && ours);
  if (opts.hitsStructures) {
    for (const structure of world.structures) {
      if (structure.hp <= 0) continue;
      const at = nearestOn(structure, worldX, worldY);
      if (dist2(at.x, at.y, worldX, worldY) < (radius + structure.radius) ** 2) damageStructure(world, structure, damage * X.structureFrac);
    }
  }
  world.events.emit('explosion', { x: worldX, y: worldY, radius: size, big: size > X.bigFrom, source: opts.source || 'strike', owner: opts.owner || 'strike', lift });
  if (ours) wearShields(world, [[worldX, worldY]], radius, opts.wear === undefined ? blast * BASES.shield.blast : damage * opts.wear, opts.owner, airburstZ);
  if (shield) return;
  if (size > X.scorch.from && lift < size * X.scorch.near) world.decals.push({ x: worldX, y: worldY, r: size * X.scorch.size });
  blastObstacles(world, worldX, worldY, radius, damage, opts.source || 'strike', { ...opts, spareFuel: opts.spareFuel ?? (ours && !opts.own && (!!opts.friendly || careful(opts.owner))) });
}

// ---------------------------------------------------------------- the map breaking

/** Explosion damage on every obstacle in a circle (terrain applies falloff and each kind's blast factor, or that for the player's own strikes); wreck what breaks. */
export function blastObstacles(
  world: World, worldX: number, worldY: number, radius: number, amount: number, by: string,
  { own = false, fall, blast, spareFuel = false, airburstZ }: BlastSettings = {}
) {
  if (amount <= 0) return;
  for (const obstacle of damageObstacles(world.map, worldX, worldY, radius, amount, { by, own, fall, blast, spareFuel, airburstZ })) wreckObstacle(world, obstacle, by);
}

/**
 * A shot or a body hit one obstacle at (x, y): wreck it if it broke (a tall one falls away from the hit), otherwise a
 * throttled chip event. source: 'bullet' (the kind's bullet factor) or 'raw'. What would go off stops the rounds of our own machines unharmed.
 */
export function hitObstacle(world: World, obstacle: Obstacle, amount: number, by: string, worldX: number, worldY: number, source = 'bullet') {
  if (!(careful(by) && goesOff(obstacle)) && damageObstacle(world.map, obstacle, amount, { source, by, x: worldX, y: worldY })) {
    wreckObstacle(world, obstacle, by);
    return;
  }
  const last = world.obstacleHits.get(obstacle.id);
  if (last !== undefined && world.time - last < DESTRUCTION.hitEventGap) return;
  world.obstacleHits.set(obstacle.id, world.time);
  world.events.emit('obstacleHit', { id: obstacle.id, kind: obstacle.kind, x: worldX, y: worldY, amount: Number.isFinite(obstacle.maxHp) ? amount : 0 });
}

/** An obstacle was destroyed: announce the collapse, then queue its chain blast and its fall (both telegraphed). harmless: it only goes over, and does nothing to anybody or anything. */
export function wreckObstacle(world: World, obstacle: Obstacle, by: string, { harmless = false }: { harmless?: boolean } = {}) {
  world.stats.wrecked++;
  if (obstacle.seals) world.holes++;
  const fall = obstacle.topple && { dir: obstacle.topple.dir, len: obstacle.topple.len, t: Math.max(FAIRNESS.minTelegraph, DESTRUCTION.topple.time) };
  world.events.emit('collapse', {
    id: obstacle.id, kind: obstacle.kind, style: obstacle.style, x: obstacle.x, y: obstacle.y, rot: obstacle.rot, r: obstacle.r, hw: obstacle.hw, hh: obstacle.hh, height: obstacle.height,
    explosive: !!obstacle.blast, stands: !!obstacle.blast?.stands, topple: fall, by,
  });
  if (harmless) return;
  if (obstacle.fuel) world.embers.push({ x: obstacle.x, y: obstacle.y, t: 0 });
  if (world.pendingBlasts.length >= DESTRUCTION.maxPending) return;
  if (obstacle.blast) queueChain(world, obstacle, obstacle.blast);
  if (fall) queueTopple(world, obstacle, fall);
}

/** A fuel tank or car is about to go: a flashing warning circle, then the blast after its delay. */
function queueChain(world: World, obstacle: Obstacle, blast: NonNullable<Obstacle['blast']>) {
  const hz = addHazard(world, { kind: 'circle', x: obstacle.x, y: obstacle.y, r: blast.radius, t: blast.delay, damage: 0, visualOnly: true, source: 'tank', big: true });
  const until = world.time + hz.total;
  warnResidents(world, obstacle.x, obstacle.y, blast.radius, until);
  if (world.people) alarmPeople(world, obstacle.x, obstacle.y, blast.radius, until);
  world.events.emit('tankWarn', { id: obstacle.id, x: obstacle.x, y: obstacle.y, kind: obstacle.kind, t: hz.total, r: blast.radius });
  world.pendingBlasts.push({ kind: 'chain', t: hz.total, x: obstacle.x, y: obstacle.y, radius: blast.radius, damage: blast.damage, obstacle: obstacle.kind });
}

/** A tree or tower falls along topple.dir: the strip it will land on is marked while it tips over. */
function queueTopple(world: World, obstacle: Obstacle, fall: Topple) {
  const TOPPLE = DESTRUCTION.topple;
  const x2 = obstacle.x + Math.cos(fall.dir) * fall.len, y2 = obstacle.y + Math.sin(fall.dir) * fall.len;
  const width = Math.max(TOPPLE.width, 2 * (obstacle.r ?? Math.min(obstacle.hw, obstacle.hh)));
  addHazard(world, { kind: 'line', x: obstacle.x, y: obstacle.y, x2, y2, w: width, t: fall.t, damage: 0, visualOnly: true, source: 'topple' });
  world.pendingBlasts.push({ kind: 'topple', t: fall.t, x: obstacle.x, y: obstacle.y, x2, y2, w: width, obstacle: obstacle.kind });
}

/** Damage along a fallen trunk: enemies (but for those that stride over everything, and fell most of them) and allies in the strip, the player capped like friendly fire, and the map. */
function landTopple(world: World, blast: Extract<PendingBlast, { kind: 'topple' }>) {
  const TOPPLE = DESTRUCTION.topple, owner = DESTRUCTION.envOwner;
  const [dx, dy] = norm(blast.x2 - blast.x, blast.y2 - blast.y);
  const half = Math.hypot(blast.x2 - blast.x, blast.y2 - blast.y) / 2;
  const mx = (blast.x + blast.x2) / 2, my = (blast.y + blast.y2) / 2;
  const under = (object: Point, radius: number) => segDist(object.x, object.y, blast.x, blast.y, blast.x2, blast.y2) < blast.w / 2 + radius;
  world.forEnemiesNear(mx, my, half + blast.w, (enemy) => {
    const { flying, strides, radius } = ENEMIES[enemy.type];
    if (!enemy.dead && !flying && !strides && under(enemy, radius)) blowShell(world, enemy, TOPPLE.ap, TOPPLE.damage, dx, dy, TOPPLE.knock, owner);
  });
  const player = world.player;
  if (player.mode !== 'dropping' && under(player, player.radius)) hurtPlayer(world, TOPPLE.damage * TOPPLE.playerFrac, { friendly: true, kx: dx * TOPPLE.knock, ky: dy * TOPPLE.knock });
  for (const ally of world.allies) if (!ally.dead && under(ally, ally.radius)) damageAlly(world, ally, TOPPLE.damage, { friendly: true, kx: dx * TOPPLE.knock, ky: dy * TOPPLE.knock });
  world.events.emit('impact', { x: blast.x2, y: blast.y2, r: blast.w, source: 'topple', kind: blast.obstacle });
  blastObstacles(world, blast.x2, blast.y2, blast.w, TOPPLE.obstacleDamage, 'topple');
}

/** How each queued event resolves when its timer runs out. */
const LAND = {
  chain(world: World, blast: Extract<PendingBlast, { kind: 'chain' }>) {
    world.events.emit('chainBlast', { x: blast.x, y: blast.y, radius: blast.radius, kind: blast.obstacle });
    explode(world, blast.x, blast.y, blast.radius, blast.damage, {
      ap: DESTRUCTION.chainAp, friendly: true, knock: DESTRUCTION.chainKnock, source: 'chain', owner: DESTRUCTION.envOwner,
    });
  },
  topple: landTopple,
};

/** Count down queued chain blasts and falling towers; links they trigger join the queue. */
export function updatePendingBlasts(world: World, dt: number) {
  const list = world.pendingBlasts;
  const count = list.length;
  let written = 0;
  for (let index = 0; index < count; index++) {
    const pendingBlast = list[index];
    pendingBlast.t -= dt;
    if (pendingBlast.t > 0) list[written++] = pendingBlast;
    else if (pendingBlast.kind === 'chain') LAND.chain(world, pendingBlast);
    else LAND.topple(world, pendingBlast);
  }
  for (let index = count; index < list.length; index++) list[written++] = list[index]; // links queued while resolving
  list.length = written;
}

/** The fires of burnt-out cars (OBSTACLE_RULES.embers): what walks through them burns. */
export function updateEmbers(world: World, dt: number) {
  const { r: radius, life, dps, ap, every } = OBSTACLE_RULES.embers;
  for (const timed of world.embers) {
    timed.t += dt;
    if (Math.floor(timed.t / every) === Math.floor((timed.t - dt) / every)) continue;
    world.forEnemiesNear(timed.x, timed.y, radius, (enemy) => {
      if (!enemy.dead && !ENEMIES[enemy.type].flying && dist2(enemy.x, enemy.y, timed.x, timed.y) < radius * radius) blowShell(world, enemy, ap, dps * every, 0, 0, 0, DESTRUCTION.envOwner);
    });
  }
  if (world.embers.length && world.embers[0].t > life) world.embers.shift();
}

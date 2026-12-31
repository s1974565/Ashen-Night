import type { Triple, Mix, EnemyDef, Site, Target, TargetKind, Enemy, Ally, Sentry, Resident, Person, Purse, Hazard, World, AttackSource, AttackShape, HitOptions } from '../types.ts';
import type { Structure, Train } from '../director.ts';
import type { Point } from '../../core/math.ts';
// Where the swarm's attacks go: who stands in the way of a hit, what it does to them, and the bolts and telegraphed areas that
// carry it there.
import { ALLIES, ENEMIES, ENEMY_AI as AI, RESIDENTS } from '../../config/index.ts';
import { behindGate, nearestOn } from '../../core/world/gate.ts';
import { clamp, dist2, norm, segDist } from '../../core/math.ts';
import { blastObstacles, damageAlly, damageStructure, hitObstacle, hurtPlayer, onTheLine } from '../combat.ts';
import { blastDome, domeAgainst, domeOnPath, wearDome } from '../domes.ts';
import { addHazard } from '../hazards.ts';
import { killPerson } from '../people.ts';
import { hitResidents, killResident, nearestResident } from '../residents.ts';
import { breakable, damageSentry, footOf, reachable } from '../sentries.ts';
import { standing, underWay } from '../sites.ts';
import { coverOn, feetAt, heightAt, landsAt, shotBlocked } from '../terrain.ts';
import { radiusOf } from './body.ts';
import { seen } from './senses.ts';

const SHAPE: AttackShape = { kind: 'circle', x: 0, y: 0, r: 0, top: undefined, purse: undefined, from: undefined, low: false }; // scratch hit circle
const NOTHING: Partial<AttackShape> = {}, VICTIMS: Target[] = [], VKINDS: TargetKind[] = [];

function overlaps(shape: AttackShape, worldX: number, worldY: number, radius: number) {
  if (shape.kind === 'line') return segDist(worldX, worldY, shape.x, shape.y, shape.x2!, shape.y2!) < shape.w! / 2 + radius;
  return dist2(worldX, worldY, shape.x, shape.y) < (shape.r! + radius) ** 2;
}

/** Does it touch a site? A gate is tried at the point of it that lies nearest to where the shape is level with it. */
function touchesSite(shape: AttackShape, site: Structure | Train) {
  let { x: worldX, y: worldY } = shape;
  if (site.half && shape.kind === 'line') {
    const from = behindGate(site, worldX, worldY), to = behindGate(site, shape.x2!, shape.y2!), time = from === to ? 0 : clamp(from / (from - to), 0, 1);
    worldX += (shape.x2! - worldX) * time;
    worldY += (shape.y2! - worldY) * time;
  }
  const at = nearestOn(site, worldX, worldY);
  return overlaps(shape, at.x, at.y, site.radius);
}

function addVictim(count: number, target: Target, kind: TargetKind) {
  VICTIMS[count] = target;
  VKINDS[count] = kind;
  return count + 1;
}

/** Does whoever is at (x, y) stand higher than `reach`, up on a wall or a cliff at whose foot it strikes? */
const isAbove = (world: World, { x: worldX, y: worldY }: Point, reach: number) => reach < Infinity && heightAt(world.map, worldX, worldY) > reach;

/** Fill VICTIMS/VKINDS with the player-side things inside `shape`; returns the count. shape.top: how high it reaches, where that is more than anybody on the ground there does; reach: nobody who stands higher than that is met. */
function collectVictims(world: World, shape: AttackShape, firstOnly: boolean, reach = Infinity) {
  let count = 0;
  const player = world.player;
  if (player.mode !== 'dropping' && overlaps(shape, player.x, player.y, player.radius * AI.playerHitScale) && !isAbove(world, player, reach)) {
    count = addVictim(count, player, 'player');
    if (firstOnly) return count;
  }
  for (const ally of world.allies) {
    if (ally.dead || !overlaps(shape, ally.x, ally.y, radiusOf(ally)) || isAbove(world, ally, reach)) continue;
    count = addVictim(count, ally, 'ally');
    if (firstOnly) return count;
  }
  for (const sentry of world.sentries) {
    if (!(reachable(world, sentry, shape.x, shape.y) || (breakable(sentry) && footOf(world, sentry) < shape.top!)) || !overlaps(shape, sentry.x, sentry.y, sentry.radius)) continue;
    count = addVictim(count, sentry, 'sentry');
    if (firstOnly) return count;
  }
  for (const structure of world.structures) {
    if (!standing(structure) || !touchesSite(shape, structure)) continue;
    count = addVictim(count, structure, 'site');
    if (firstOnly) return count;
  }
  for (const truck of world.trucks) {
    if (!underWay(truck) || !overlaps(shape, truck.x, truck.y, truck.radius)) continue;
    count = addVictim(count, truck, 'site');
    if (firstOnly) return count;
  }
  for (const train of world.trains) {
    if (!onTheLine(train) || !touchesSite(shape, train)) continue;
    count = addVictim(count, train, 'site');
    if (firstOnly) return count;
  }
  if (firstOnly) {
    const one = nearestResident(world, shape.x, shape.y, shape.r! + RESIDENTS.radius);
    if (one) count = addVictim(count, one, 'resident');
  }
  return count;
}

/** Hurt the player by no more than the attack it is part of has left for them (hazards.ts purseOf). */
function hurtWithin(world: World, purse: Purse | 0 | undefined, damage: number, opts?: HitOptions) {
  if (!purse) return hurtPlayer(world, damage, opts);
  const { maxHp } = world.player, dealt = hurtPlayer(world, Math.min(damage, Math.min(purse.left, purse.pace) * maxHp), opts);
  purse.left = Math.max(0, purse.left - dealt / maxHp);
  return dealt;
}

/** How high over the ground somebody is met by what strikes straight at them. */
export function heightOver(world: World, target: Target, kind: TargetKind) {
  if (kind === 'wall') return 0;
  if (kind === 'sentry') return target.up! + AI.aimZ.site;
  return kind === 'person' || kind === 'resident' ? AI.aimZ.pilot : aimHeight(world, target, kind);
}
const bodyOf = (world: World, target: Target, kind: TargetKind, low?: boolean): Triple => [target.x, target.y, heightAt(world.map, target.x, target.y) + (low ? 0 : heightOver(world, target, kind))];

/** Is somebody covered from an attack that strikes straight out from src.from, by the ground or what stands on it? low: it runs along the ground and has to get at their feet. */
const isCovered = (world: World, target: Target, kind: TargetKind, { from, low }: AttackSource) => !!from && coverOn(world.map, from, bodyOf(world, target, kind, low), { spare: target.radius ?? 0 }) < 1;

/** The gates that it touches and that can be broken. */
export const gatesUnder = (world: World, shape: AttackShape) => world.structures.filter((structure) => structure.half && structure.hp > 0 && !structure.sealed && touchesSite(shape, structure));

/** The great guns that it touches, that stand no higher than it reaches (shape.top) and that nothing covers. */
export const gunsUnder = (world: World, shape: AttackShape) => world.sentries.filter((sentry) => sentry.kind === 'siege' && breakable(sentry) && footOf(world, sentry) < shape.top! && overlaps(shape, sentry.x, sentry.y, sentry.radius) && !isCovered(world, sentry, 'sentry', shape));

/** Hurt one player-side target, unless a dome stands between (over the part of a site that is met) or, of anybody but a site, something else does (isCovered). src: {x, y} knock origin, optional {ox, oy} attacker position for the HUD, {purse, from, low}. */
export function strike(world: World, target: Target, kind: TargetKind, amount: number, src: AttackSource, knock: number, contact = false) {
  const at = kind === 'site' ? nearestOn(target, src.x, src.y) : target;
  if (domeAgainst(world, at.x, at.y, src) || (kind !== 'site' && isCovered(world, target, kind, src))) return;
  if (kind === 'person') return killPerson(world, target as Person, src);
  if (kind === 'resident') return killResident(world, target as Resident);
  if (kind === 'site') return damageStructure(world, target as Site, amount * world.diff.enemyDmg);
  const dmg = amount * world.diff.enemyDmg;
  if (kind === 'sentry') return damageSentry(world, target as Sentry, dmg, false, { x: src.ox ?? src.owner?.x ?? src.x, y: src.oy ?? src.owner?.y ?? src.y });
  const [nx, ny] = norm(target.x - src.x, target.y - src.y);
  const opts = { kx: nx * knock, ky: ny * knock, fromX: src.ox ?? src.x, fromY: src.oy ?? src.y, contact };
  if (kind === 'player') hurtWithin(world, src.purse, dmg, opts);
  else damageAlly(world, target as Ally, dmg, opts);
}

/** Those who wait to get away within r of (x, y), but for whom a dome or anything else covers against `src`, or who stands higher than `reach`. */
const hitCrowd = (world: World, worldX: number, worldY: number, radius: number, src: AttackSource, reach: number) => hitResidents(
  world, worldX, worldY, radius, 'swarm',
  (resident) => isAbove(world, resident, reach) || domeAgainst(world, resident.x, resident.y, src) || isCovered(world, resident, 'resident', src)
);

/** The circle that people are looked for in: [x, y, r]; of a line its far end, where it burns. */
const middleOf = (shape: AttackShape): Triple => (shape.kind === 'line' ? [shape.x2!, shape.y2!, shape.w! / 2] : [shape.x, shape.y, shape.r!]);

/** How high what bursts at the middle of a circle gets: as far up as to its rim. What strikes straight at them (shape.from) is held off by what covers them (isCovered). */
const reachOf = (world: World, shape: AttackShape) => (shape.kind === 'circle' && !shape.from ? heightAt(world.map, shape.x, shape.y) + shape.r! : Infinity);

/**
 * Area damage to every player-side target in `shape` (structures take AI.siteFrac). A dome that it touches from outside takes it for all who stand in there. take(t, kind, amount): what becomes of whoever is met, where that is more than a blow.
 */
export function blast(
  world: World, shape: AttackShape, damage: number, knock: number,
  take = (target: Target, kind: TargetKind, amount: number) => strike(world, target, kind, amount, shape, knock)
) {
  const middle = middleOf(shape), reach = reachOf(world, shape);
  const count = collectVictims(world, shape, false, reach);
  for (const person of world.people?.list ?? []) if (!person.dead && person.state !== 'gone' && overlaps(shape, person.x, person.y, 0) && !isAbove(world, person, reach)) strike(world, person, 'person', 0, shape, 0);
  hitCrowd(world, ...middle, shape, reach);
  for (let index = 0; index < count; index++) {
    take(VICTIMS[index], VKINDS[index], VKINDS[index] === 'site' ? damage * AI.siteFrac : damage);
  }
  // Keep the dome in place for everyone protected from its final hit.
  if (world.domes.length) blastDome(world, ...middle, damage, shape);
}

/** A landed attack: area damage, impact event (lift: how high above the ground it burst, on a body) and scorch decal; heavy attacks also break the cover they land on. */
export function impactAt(world: World, shape: AttackShape, damage: number, knock: number, source: string, lift = 0) {
  const { x: worldX, y: worldY, r: radius, owner } = shape as AttackShape & { r: number }; // blast() may reuse the scratch shape
  blast(world, shape, damage, knock);
  world.events.emit('impact', { x: worldX, y: worldY, r: radius, source, lift, by: owner?.type });
  if (!lift) world.decals.push({ x: worldX, y: worldY, r: radius * AI.decalScale, enemy: true });
  if ((AI.wreck as Mix)[source]) blastObstacles(world, worldX, worldY, radius, damage * (AI.wreck as Mix)[source], source);
}

/** of: the attack it belongs to, {top, purse, from}, if that has any. */
export function circleAt(worldX: number, worldY: number, radius: number, { top, purse, from } = NOTHING) {
  SHAPE.top = top;
  SHAPE.purse = purse;
  SHAPE.from = from;
  SHAPE.kind = 'circle';
  SHAPE.x = worldX;
  SHAPE.y = worldY;
  SHAPE.r = radius;
  return SHAPE;
}

/** Hit each target touched during an attack once (charger dash), but nobody who stands over its head. */
export function ram(world: World, enemy: Enemy, def: EnemyDef, damage: number, knock: number) {
  const reach = feetAt(world.map, enemy.x, enemy.y, def.height) + def.height, count = collectVictims(world, circleAt(enemy.x, enemy.y, def.radius), false, reach);
  hitCrowd(world, enemy.x, enemy.y, def.radius, enemy, reach);
  for (let index = 0; index < count; index++) {
    if (enemy.hits!.includes(VICTIMS[index])) continue;
    enemy.hits!.push(VICTIMS[index]);
    strike(world, VICTIMS[index], VKINDS[index], damage, enemy, knock);
  }
}

/** A lobbed shot: the landing circle is the telegraph, the hazard deals the damage. What a giant throws may come down before (tx, ty), on a ridge or roof. after: what it leaves behind {active, dps, brood} (landings.ts), and the purse it shares with the others of its salvo. */
export function lob(world: World, enemy: Enemy, tx: number, ty: number, radius: number, flight: number, damage: number, source: string, after?: Partial<Hazard>) {
  const { height, lobFrom = 0, boss } = ENEMIES[enemy.type], [worldX, worldY] = boss ? landsAt(world.map, enemy.x, enemy.y, tx, ty) : [tx, ty];
  addHazard(world, { kind: 'circle', x: worldX, y: worldY, r: radius, t: flight, damage, ox: enemy.x, oy: enemy.y, oz: height * lobFrom, by: enemy.type, source, ...after });
  world.events.emit('enemyShot', { x: enemy.x, y: enemy.y, z: height * (lobFrom || 1), enemy: enemy.type, lob: true, tx: worldX, ty: worldY, source });
}

/** Height a bolt aims at when it reaches the target: chest height of the mech, pilot, ally or structure. */
function aimHeight(world: World, target: Target, kind: TargetKind) {
  const AIM_HEIGHT = AI.aimZ;
  if (kind === 'player') return world.player.z + (world.player.mode === 'mech' ? AIM_HEIGHT.mech : AIM_HEIGHT.pilot);
  if (kind === 'ally') return (ALLIES[target.type!]?.height ?? AIM_HEIGHT.pilot) * AIM_HEIGHT.allyFrac;
  return AIM_HEIGHT.site;
}

const AIM = { x: 0, y: 0 }; // scratch

/** Where the sensed target will be in `t` s if it walks on as it does now, at no more than `lead` units a second: whoever dashes or turns is not there. */
export function ahead(time: number, lead: number) {
  const vx = seen.t!.vx || 0, vy = seen.t!.vy || 0, factor = Math.min(1, lead / (Math.hypot(vx, vy) || 1)) * time;
  AIM.x = seen.x + vx * factor;
  AIM.y = seen.y + vy * factor;
  return AIM;
}

/** A glowing bolt aimed at where the target is now, or with burst.lead at where it walks to (dodging gets out of its way either way); it descends from the muzzle onto the target. */
export function fireBolt(world: World, enemy: Enemy, def: EnemyDef, spread: number) {
  const attack = def.burst! as NonNullable<EnemyDef['burst']> & { lead?: number };
  let ux = seen.ux, uy = seen.uy, distance = seen.d;
  if (attack.lead) {
    for (let index = 0; index < 2; index++) {
      const at = ahead(Math.max(distance - def.radius, 0) / attack.speed, attack.lead);
      distance = Math.max(1, Math.hypot(at.x - enemy.x, at.y - enemy.y));
      ux = (at.x - enemy.x) / distance;
      uy = (at.y - enemy.y) / distance;
    }
  }
  const angle = Math.atan2(uy, ux) + spread;
  const cosine = Math.cos(angle), sine = Math.sin(angle);
  const worldX = enemy.x + cosine * def.radius, worldY = enemy.y + sine * def.radius, height = def.height * attack.muzzle;
  const flight = Math.max(distance - def.radius, def.radius) / attack.speed; // s until it reaches the target (never zero)
  world.enemyShots.push({ x: worldX, y: worldY, z: height, vx: cosine * attack.speed, vy: sine * attack.speed, vz: (aimHeight(world, seen.t!, seen.kind) - height) / flight,
    damage: attack.damage, radius: attack.radius, life: attack.life, kind: 'bolt', enemy: enemy.type, knock: attack.knock, ox: enemy.x, oy: enemy.y });
  world.events.emit('enemyShot', { x: worldX, y: worldY, z: height, enemy: enemy.type });
}

const boltStart: Triple = [0, 0, 0], boltEnd: Triple = [0, 0, 0];

/** Move enemy bolts; they stop at the first player-side target, shot-blocking obstacle or dome. */
export function updateEnemyShots(world: World, dt: number) {
  const list = world.enemyShots;
  let written = 0;
  for (let index = 0; index < list.length; index++) {
    const enemyShot = list[index];
    if (world.domes.length) {
      boltStart[0] = enemyShot.x;
      boltStart[1] = enemyShot.y;
      boltStart[2] = heightAt(world.map, enemyShot.x, enemyShot.y) + enemyShot.z;
    }
    enemyShot.x += enemyShot.vx * dt;
    enemyShot.y += enemyShot.vy * dt;
    enemyShot.z = Math.max(0, enemyShot.z + enemyShot.vz * dt);
    enemyShot.life -= dt;
    if (enemyShot.life <= 0 || !world.inArena(enemyShot.x, enemyShot.y, AI.bounds)) continue;
    if (world.domes.length) {
      boltEnd[0] = enemyShot.x;
      boltEnd[1] = enemyShot.y;
      boltEnd[2] = heightAt(world.map, enemyShot.x, enemyShot.y) + enemyShot.z;
      const hit = domeOnPath(world, boltStart, boltEnd, enemyShot);
      if (hit) {
        wearDome(world, hit.dome, enemyShot.damage, hit.x, hit.y, hit.z, enemyShot.enemy);
        continue;
      }
    }
    const blocked = shotBlocked(world.map, enemyShot.x, enemyShot.y, enemyShot.z); // bolts high enough pass over low cover
    if (blocked || collectVictims(world, circleAt(enemyShot.x, enemyShot.y, enemyShot.radius), true)) {
      if (blocked) hitObstacle(world, blocked, enemyShot.damage, 'enemy', enemyShot.x, enemyShot.y);
      else strike(world, VICTIMS[0], VKINDS[0], enemyShot.damage, enemyShot, enemyShot.knock);
      world.events.emit('impact', { x: enemyShot.x, y: enemyShot.y, r: AI.boltImpact, source: enemyShot.kind });
      continue;
    }
    list[written++] = enemyShot;
  }
  list.length = written;
}

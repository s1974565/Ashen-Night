// Where the swarm's attacks go: who stands in the way of a hit, what it does to them, and the bolts and telegraphed areas that
// carry it there.
import { ALLIES, ENEMIES, ENEMY_AI as AI, RESIDENTS } from '../../config/index.js';
import { behindGate, nearestOn } from '../../core/gate.js';
import { clamp, dist2, norm, segDist } from '../../core/math.js';
import { blastObstacles, damageAlly, damageStructure, hitObstacle, hurtPlayer, onTheLine } from '../combat.js';
import { blastDome, domeAgainst, shotOnDome } from '../domes.js';
import { addHazard } from '../hazards.js';
import { killPerson } from '../people.js';
import { hitResidents, killResident, nearestResident } from '../residents.js';
import { breakable, damageSentry, footOf, reachable } from '../sentries.js';
import { standing, underWay } from '../sites.js';
import { coverOn, feetAt, heightAt, landsAt, shotBlocked } from '../terrain.js';
import { radiusOf } from './body.js';
import { seen } from './senses.js';

const SHAPE = { kind: 'circle', x: 0, y: 0, r: 0, top: undefined, purse: undefined, from: undefined, low: false }; // scratch hit circle
const NOTHING = {}, VICTIMS = [], VKINDS = [];

function overlaps(shape, x, y, r) {
  if (shape.kind === 'line') return segDist(x, y, shape.x, shape.y, shape.x2, shape.y2) < shape.w / 2 + r;
  return dist2(x, y, shape.x, shape.y) < (shape.r + r) ** 2;
}

/** Does it touch a site? A gate is tried at the point of it that lies nearest to where the shape is level with it. */
function touchesSite(shape, s) {
  let { x, y } = shape;
  if (s.half && shape.kind === 'line') {
    const from = behindGate(s, x, y), to = behindGate(s, shape.x2, shape.y2), t = from === to ? 0 : clamp(from / (from - to), 0, 1);
    x += (shape.x2 - x) * t;
    y += (shape.y2 - y) * t;
  }
  const at = nearestOn(s, x, y);
  return overlaps(shape, at.x, at.y, s.radius);
}

function addVictim(n, t, kind) {
  VICTIMS[n] = t;
  VKINDS[n] = kind;
  return n + 1;
}

/** Does whoever is at (x, y) stand higher than `reach`, up on a wall or a cliff at whose foot it strikes? */
const isAbove = (world, { x, y }, reach) => reach < Infinity && heightAt(world.map, x, y) > reach;

/** Fill VICTIMS/VKINDS with the player-side things inside `shape`; returns the count. shape.top: how high it reaches, where that is more than anybody on the ground there does; reach: nobody who stands higher than that is met. */
function collectVictims(world, shape, firstOnly, reach = Infinity) {
  let n = 0;
  const p = world.player;
  if (p.mode !== 'dropping' && overlaps(shape, p.x, p.y, p.radius * AI.playerHitScale) && !isAbove(world, p, reach)) {
    n = addVictim(n, p, 'player');
    if (firstOnly) return n;
  }
  for (const a of world.allies) {
    if (a.dead || !overlaps(shape, a.x, a.y, radiusOf(a)) || isAbove(world, a, reach)) continue;
    n = addVictim(n, a, 'ally');
    if (firstOnly) return n;
  }
  for (const s of world.sentries) {
    if (!(reachable(world, s, shape.x, shape.y) || (breakable(s) && footOf(world, s) < shape.top)) || !overlaps(shape, s.x, s.y, s.radius)) continue;
    n = addVictim(n, s, 'sentry');
    if (firstOnly) return n;
  }
  for (const s of world.structures) {
    if (!standing(s) || !touchesSite(shape, s)) continue;
    n = addVictim(n, s, 'site');
    if (firstOnly) return n;
  }
  for (const t of world.trucks) {
    if (!underWay(t) || !overlaps(shape, t.x, t.y, t.radius)) continue;
    n = addVictim(n, t, 'site');
    if (firstOnly) return n;
  }
  for (const t of world.trains) {
    if (!onTheLine(t) || !touchesSite(shape, t)) continue;
    n = addVictim(n, t, 'site');
    if (firstOnly) return n;
  }
  if (firstOnly) {
    const one = nearestResident(world, shape.x, shape.y, shape.r + RESIDENTS.radius);
    if (one) n = addVictim(n, one, 'resident');
  }
  return n;
}

/** Hurt the player by no more than the attack it is part of has left for them (hazards.js purseOf). */
function hurtWithin(world, purse, damage, opts) {
  if (!purse) return hurtPlayer(world, damage, opts);
  const { maxHp } = world.player, dealt = hurtPlayer(world, Math.min(damage, Math.min(purse.left, purse.pace) * maxHp), opts);
  purse.left = Math.max(0, purse.left - dealt / maxHp);
  return dealt;
}

/** How high over the ground somebody is met by what strikes straight at them. */
export function heightOver(world, t, kind) {
  if (kind === 'wall') return 0;
  if (kind === 'sentry') return t.up + AI.aimZ.site;
  return kind === 'person' || kind === 'resident' ? AI.aimZ.pilot : aimHeight(world, t, kind);
}
const bodyOf = (world, t, kind, low) => [t.x, t.y, heightAt(world.map, t.x, t.y) + (low ? 0 : heightOver(world, t, kind))];

/** Is somebody covered from an attack that strikes straight out from src.from, by the ground or what stands on it? low: it runs along the ground and has to get at their feet. */
const isCovered = (world, t, kind, { from, low }) => !!from && coverOn(world.map, from, bodyOf(world, t, kind, low), { spare: t.radius ?? 0 }) < 1;

/** The gates that it touches and that can be broken. */
export const gatesUnder = (world, shape) => world.structures.filter((s) => s.half && s.hp > 0 && !s.sealed && touchesSite(shape, s));

/** The great guns that it touches, that stand no higher than it reaches (shape.top) and that nothing covers. */
export const gunsUnder = (world, shape) => world.sentries.filter((s) => s.kind === 'siege' && breakable(s) && footOf(world, s) < shape.top && overlaps(shape, s.x, s.y, s.radius) && !isCovered(world, s, 'sentry', shape));

/** Hurt one player-side target, unless a dome stands between (over the part of a site that is met) or, of anybody but a site, something else does (isCovered). src: {x, y} knock origin, optional {ox, oy} attacker position for the HUD, {purse, from, low}. */
export function strike(world, t, kind, amount, src, knock, contact = false) {
  const at = kind === 'site' ? nearestOn(t, src.x, src.y) : t;
  if (domeAgainst(world, at.x, at.y, src) || (kind !== 'site' && isCovered(world, t, kind, src))) return;
  if (kind === 'person') return killPerson(world, t, src);
  if (kind === 'resident') return killResident(world, t);
  if (kind === 'site') return damageStructure(world, t, amount * world.diff.enemyDmg);
  const dmg = amount * world.diff.enemyDmg;
  if (kind === 'sentry') return damageSentry(world, t, dmg, false, { x: src.ox ?? src.owner?.x ?? src.x, y: src.oy ?? src.owner?.y ?? src.y });
  const [nx, ny] = norm(t.x - src.x, t.y - src.y);
  const opts = { kx: nx * knock, ky: ny * knock, fromX: src.ox ?? src.x, fromY: src.oy ?? src.y, contact };
  if (kind === 'player') hurtWithin(world, src.purse, dmg, opts);
  else damageAlly(world, t, dmg, opts);
}

/** Those who wait to get away within r of (x, y), but for whom a dome or anything else covers against `src`, or who stands higher than `reach`. */
const hitCrowd = (world, x, y, r, src, reach) => hitResidents(world, x, y, r, 'swarm', (p) => isAbove(world, p, reach) || domeAgainst(world, p.x, p.y, src) || isCovered(world, p, 'resident', src));

/** The circle that people are looked for in: [x, y, r]; of a line its far end, where it burns. */
const middleOf = (shape) => (shape.kind === 'line' ? [shape.x2, shape.y2, shape.w / 2] : [shape.x, shape.y, shape.r]);

/** How high what bursts at the middle of a circle gets: as far up as to its rim. What strikes straight at them (shape.from) is held off by what covers them (isCovered). */
const reachOf = (world, shape) => (shape.kind === 'circle' && !shape.from ? heightAt(world.map, shape.x, shape.y) + shape.r : Infinity);

/**
 * Area damage to every player-side target in `shape` (structures take AI.siteFrac). A dome that it touches from outside takes it for all who stand in there. take(t, kind, amount): what becomes of whoever is met, where that is more than a blow.
 */
export function blast(world, shape, damage, knock, take = (t, kind, amount) => strike(world, t, kind, amount, shape, knock)) {
  const middle = middleOf(shape), reach = reachOf(world, shape);
  if (world.domes.length) blastDome(world, ...middle, damage, shape);
  const n = collectVictims(world, shape, false, reach);
  for (const p of world.people?.list ?? []) if (!p.dead && p.state !== 'gone' && overlaps(shape, p.x, p.y, 0) && !isAbove(world, p, reach)) strike(world, p, 'person', 0, shape, 0);
  hitCrowd(world, ...middle, shape, reach);
  for (let i = 0; i < n; i++) {
    take(VICTIMS[i], VKINDS[i], VKINDS[i] === 'site' ? damage * AI.siteFrac : damage);
  }
}

/** A landed attack: area damage, impact event (lift: how high above the ground it burst, on a body) and scorch decal; heavy attacks also break the cover they land on. */
export function impactAt(world, shape, damage, knock, source, lift = 0) {
  const { x, y, r, owner } = shape; // blast() may reuse the scratch shape
  blast(world, shape, damage, knock);
  world.events.emit('impact', { x, y, r, source, lift, by: owner?.type });
  if (!lift) world.decals.push({ x, y, r: r * AI.decalScale, enemy: true });
  if (AI.wreck[source]) blastObstacles(world, x, y, r, damage * AI.wreck[source], source);
}

/** of: the attack it belongs to, {top, purse, from}, if that has any. */
export function circleAt(x, y, r, { top, purse, from } = NOTHING) {
  SHAPE.top = top;
  SHAPE.purse = purse;
  SHAPE.from = from;
  SHAPE.kind = 'circle';
  SHAPE.x = x;
  SHAPE.y = y;
  SHAPE.r = r;
  return SHAPE;
}

/** Hit each target touched during an attack once (charger dash), but nobody who stands over its head. */
export function ram(world, e, def, damage, knock) {
  const reach = feetAt(world.map, e.x, e.y, def.height) + def.height, n = collectVictims(world, circleAt(e.x, e.y, def.radius), false, reach);
  hitCrowd(world, e.x, e.y, def.radius, e, reach);
  for (let i = 0; i < n; i++) {
    if (e.hits.includes(VICTIMS[i])) continue;
    e.hits.push(VICTIMS[i]);
    strike(world, VICTIMS[i], VKINDS[i], damage, e, knock);
  }
}

/** A lobbed shot: the landing circle is the telegraph, the hazard deals the damage. What a giant throws may come down before (tx, ty), on a ridge or roof. after: what it leaves behind {active, dps, brood} (landings.js), and the purse it shares with the others of its salvo. */
export function lob(world, e, tx, ty, r, flight, damage, source, after) {
  const { height, lobFrom = 0, boss } = ENEMIES[e.type], [x, y] = boss ? landsAt(world.map, e.x, e.y, tx, ty) : [tx, ty];
  addHazard(world, { kind: 'circle', x, y, r, t: flight, damage, ox: e.x, oy: e.y, oz: height * lobFrom, by: e.type, source, ...after });
  world.events.emit('enemyShot', { x: e.x, y: e.y, z: height * (lobFrom || 1), enemy: e.type, lob: true, tx: x, ty: y, source });
}

/** Height a bolt aims at when it reaches the target: chest height of the mech, pilot, ally or structure. */
function aimHeight(world, t, kind) {
  const Z = AI.aimZ;
  if (kind === 'player') return world.player.z + (world.player.mode === 'mech' ? Z.mech : Z.pilot);
  if (kind === 'ally') return (ALLIES[t.type]?.height ?? Z.pilot) * Z.allyFrac;
  return Z.site;
}

const AIM = { x: 0, y: 0 }; // scratch

/** Where the sensed target will be in `t` s if it walks on as it does now, at no more than `lead` units a second: whoever dashes or turns is not there. */
export function ahead(t, lead) {
  const vx = seen.t.vx || 0, vy = seen.t.vy || 0, k = Math.min(1, lead / (Math.hypot(vx, vy) || 1)) * t;
  AIM.x = seen.x + vx * k;
  AIM.y = seen.y + vy * k;
  return AIM;
}

/** A glowing bolt aimed at where the target is now, or with burst.lead at where it walks to (dodging gets out of its way either way); it descends from the muzzle onto the target. */
export function fireBolt(world, e, def, spread) {
  const b = def.burst;
  let ux = seen.ux, uy = seen.uy, d = seen.d;
  if (b.lead) {
    for (let i = 0; i < 2; i++) {
      const at = ahead(Math.max(d - def.radius, 0) / b.speed, b.lead);
      d = Math.max(1, Math.hypot(at.x - e.x, at.y - e.y));
      ux = (at.x - e.x) / d;
      uy = (at.y - e.y) / d;
    }
  }
  const a = Math.atan2(uy, ux) + spread;
  const c = Math.cos(a), s = Math.sin(a);
  const x = e.x + c * def.radius, y = e.y + s * def.radius, z = def.height * b.muzzle;
  const flight = Math.max(d - def.radius, def.radius) / b.speed; // s until it reaches the target (never zero)
  world.enemyShots.push({ x, y, z, vx: c * b.speed, vy: s * b.speed, vz: (aimHeight(world, seen.t, seen.kind) - z) / flight,
    damage: b.damage, radius: b.radius, life: b.life, kind: 'bolt', enemy: e.type, knock: b.knock, ox: e.x, oy: e.y });
  world.events.emit('enemyShot', { x, y, z, enemy: e.type });
}

/** Move enemy bolts; they stop at the first player-side target, shot-blocking obstacle or dome. */
export function updateEnemyShots(world, dt) {
  const list = world.enemyShots;
  let w = 0;
  for (let i = 0; i < list.length; i++) {
    const s = list[i];
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.z = Math.max(0, s.z + s.vz * dt);
    s.life -= dt;
    if (s.life <= 0 || !world.inArena(s.x, s.y, AI.bounds) || (world.domes.length && shotOnDome(world, s, dt))) continue;
    const blocked = shotBlocked(world.map, s.x, s.y, s.z); // bolts high enough pass over low cover
    if (blocked || collectVictims(world, circleAt(s.x, s.y, s.radius), true)) {
      if (blocked) hitObstacle(world, blocked, s.damage, 'enemy', s.x, s.y);
      else strike(world, VICTIMS[0], VKINDS[0], s.damage, s, s.knock);
      world.events.emit('impact', { x: s.x, y: s.y, r: AI.boltImpact, source: s.kind });
      continue;
    }
    list[w++] = s;
  }
  list.length = w;
}

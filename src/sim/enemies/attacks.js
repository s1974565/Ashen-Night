// Where the swarm's attacks go: who stands in the way of a hit, what it does to them, and the bolts and telegraphed areas that
// carry it there.
import { ALLIES, ENEMIES, ENEMY_AI as AI } from '../../config/index.js';
import { TAU, clamp, dist2, norm, segDist } from '../../core/math.js';
import { blastObstacles, damageAlly, damageStructure, hitObstacle, hurtPlayer } from '../combat.js';
import { addHazard } from '../hazards.js';
import { hullTop } from '../hull.js';
import { breakable, damageSentry } from '../sentries.js';
import { nearestX } from '../sites.js';
import { shotBlocked } from '../terrain.js';
import { handful, radiusOf, roomLeft, spawnEnemy } from './body.js';
import { seen } from './senses.js';

const SHAPE = { kind: 'circle', x: 0, y: 0, r: 0 }; // scratch hit circle
const VICTIMS = [], VKINDS = [];

function overlaps(shape, x, y, r) {
  if (shape.kind === 'line') return segDist(x, y, shape.x, shape.y, shape.x2, shape.y2) < shape.w / 2 + r;
  return dist2(x, y, shape.x, shape.y) < (shape.r + r) ** 2;
}

/** Does it touch a site? A gate is tried at the point of it that lies nearest to where the shape is level with it. */
function touchesSite(shape, s) {
  let { x } = shape;
  if (s.half && shape.kind === 'line' && shape.y2 !== shape.y) x += (shape.x2 - shape.x) * clamp((s.y - shape.y) / (shape.y2 - shape.y), 0, 1);
  return overlaps(shape, nearestX(s, x), s.y, s.radius);
}

function addVictim(n, t, kind) {
  VICTIMS[n] = t;
  VKINDS[n] = kind;
  return n + 1;
}

/** Fill VICTIMS/VKINDS with the player-side things inside `shape`; returns the count. */
function collectVictims(world, shape, firstOnly) {
  let n = 0;
  const p = world.player;
  if (p.mode !== 'dropping' && overlaps(shape, p.x, p.y, p.radius * AI.playerHitScale)) {
    n = addVictim(n, p, 'player');
    if (firstOnly) return n;
  }
  for (const a of world.allies) {
    if (a.dead || !overlaps(shape, a.x, a.y, radiusOf(a))) continue;
    n = addVictim(n, a, 'ally');
    if (firstOnly) return n;
  }
  for (const s of world.sentries) {
    if (!breakable(s) || !overlaps(shape, s.x, s.y, s.radius)) continue;
    n = addVictim(n, s, 'sentry');
    if (firstOnly) return n;
  }
  for (const s of world.structures) {
    if (s.hp <= 0 || s.sealed || !touchesSite(shape, s)) continue;
    n = addVictim(n, s, 'site');
    if (firstOnly) return n;
  }
  for (const t of world.trucks) {
    if (t.state !== 'driving' || t.hp <= 0 || !overlaps(shape, t.x, t.y, t.radius)) continue;
    n = addVictim(n, t, 'site');
    if (firstOnly) return n;
  }
  return n;
}

/** Share of a hit that reaches a machine at (x, y): the bubble of a shield over it takes the rest. */
function unshielded(world, { x, y }) {
  let share = 1;
  for (const { def, x: fx, y: fy } of world.fields) if (def.guard < share && dist2(x, y, fx, fy) < def.radius ** 2) share = def.guard;
  return share;
}

/** Hurt one player-side target. src: {x, y} knock origin, optional {ox, oy} attacker position for the HUD. */
export function strike(world, t, kind, amount, src, knock, contact = false) {
  if (kind === 'site') return damageStructure(world, t, amount * world.diff.enemyDmg);
  const dmg = amount * world.diff.enemyDmg * unshielded(world, t);
  if (kind === 'sentry') return damageSentry(world, t, dmg);
  const [nx, ny] = norm(t.x - src.x, t.y - src.y);
  const opts = { kx: nx * knock, ky: ny * knock, fromX: src.ox ?? src.x, fromY: src.oy ?? src.y, contact };
  if (kind === 'player') hurtPlayer(world, dmg, opts);
  else damageAlly(world, t, dmg, opts);
}

/** Area damage to every player-side target in `shape` (structures take AI.siteFrac). */
export function blast(world, shape, damage, knock) {
  const n = collectVictims(world, shape, false);
  for (let i = 0; i < n; i++) {
    strike(world, VICTIMS[i], VKINDS[i], VKINDS[i] === 'site' ? damage * AI.siteFrac : damage, shape, knock);
  }
}

/** A landed attack: area damage, impact event (lift: how high above the ground it burst, on a body) and scorch decal; heavy attacks also break the cover they land on. */
export function impactAt(world, shape, damage, knock, source, lift = 0) {
  const { x, y, r } = shape; // blast() may reuse the scratch shape
  blast(world, shape, damage, knock);
  world.events.emit('impact', { x, y, r, source, lift });
  if (!lift) world.decals.push({ x, y, r: r * AI.decalScale, enemy: true });
  if (AI.wreck[source]) blastObstacles(world, x, y, r, damage * AI.wreck[source], source);
}

export function circleAt(x, y, r) {
  SHAPE.kind = 'circle';
  SHAPE.x = x;
  SHAPE.y = y;
  SHAPE.r = r;
  return SHAPE;
}

/** Hit each target touched during an attack once (charger dash). */
export function ram(world, e, def, damage, knock) {
  const n = collectVictims(world, circleAt(e.x, e.y, def.radius), false);
  for (let i = 0; i < n; i++) {
    if (e.hits.includes(VICTIMS[i])) continue;
    e.hits.push(VICTIMS[i]);
    strike(world, VICTIMS[i], VKINDS[i], damage, e, knock);
  }
}

/** A lobbed shot: the landing circle is the telegraph, the hazard deals the damage. after: what it leaves behind {active, dps, brood} (updateHazards). */
export function lob(world, e, x, y, r, flight, damage, source, after) {
  const { height, lobFrom = 0 } = ENEMIES[e.type];
  addHazard(world, { kind: 'circle', x, y, r, t: flight, damage, ox: e.x, oy: e.y, oz: height * lobFrom, source, ...after });
  world.events.emit('enemyShot', { x: e.x, y: e.y, z: height * (lobFrom || 1), enemy: e.type, lob: true, tx: x, ty: y, source });
}

/** Height a bolt aims at when it reaches the target: chest height of the mech, pilot, ally or structure. */
function aimHeight(world, t, kind) {
  const Z = AI.aimZ;
  if (kind === 'player') return world.player.z + (world.player.mode === 'mech' ? Z.mech : Z.pilot);
  if (kind === 'ally') return (ALLIES[t.type]?.height ?? Z.pilot) * Z.allyFrac;
  return Z.site;
}

/** A slow glowing bolt aimed at where the target is now (sidestepping dodges it); it descends from the muzzle onto the target. */
export function fireBolt(world, e, def, spread) {
  const b = def.burst;
  const a = Math.atan2(seen.uy, seen.ux) + spread;
  const c = Math.cos(a), s = Math.sin(a);
  const x = e.x + c * def.radius, y = e.y + s * def.radius, z = def.height * b.muzzle;
  const flight = Math.max(seen.d - def.radius, def.radius) / b.speed; // s until it reaches the target (never zero)
  world.enemyShots.push({ x, y, z, vx: c * b.speed, vy: s * b.speed, vz: (aimHeight(world, seen.t, seen.kind) - z) / flight,
    damage: b.damage, radius: b.radius, life: b.life, kind: 'bolt', enemy: e.type, knock: b.knock, ox: e.x, oy: e.y });
  world.events.emit('enemyShot', { x, y, z, enemy: e.type });
}

/** Move enemy bolts; they stop at the first player-side target or shot-blocking obstacle. */
export function updateEnemyShots(world, dt) {
  const list = world.enemyShots;
  let w = 0;
  for (let i = 0; i < list.length; i++) {
    const s = list[i];
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.z = Math.max(0, s.z + s.vz * dt);
    s.life -= dt;
    if (s.life <= 0 || !world.inArena(s.x, s.y, AI.bounds)) continue;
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

/** A firing beam, or ground that burns, ticks damage over its shape; returns true while it is still active. */
function fireBeam(world, h, dt) {
  if (!(h.active > 0)) return false;
  h.firing = true;
  h.active -= dt;
  h.tick -= dt;
  if (h.tick <= 0) {
    h.tick = AI.beamTick;
    blast(world, h, h.dps * AI.beamTick, 0);
  }
  return h.active > 0;
}

/** Its shell held machines: they climb out where it burst. */
function hatch(world, { x, y, r, brood }) {
  for (let i = Math.min(handful(world, brood.count), roomLeft(world)); i > 0; i--) {
    const a = world.rng.next() * TAU, d = world.rng.next() * r;
    spawnEnemy(world, brood.type, x + Math.cos(a) * d, y + Math.sin(a) * d, { emerge: AI.hatch });
  }
}

/** A circle comes down. batter: share of its hp that a gate in it loses, whatever its guard says; brood: what climbs out. */
function land(world, h) {
  impactAt(world, h, h.damage, AI.areaKnock, h.source, h.ox === undefined ? 0 : hullTop(world, h.x, h.y));
  if (h.batter) for (const s of world.structures) if (s.half && touchesSite(h, s)) damageStructure(world, s, s.maxHp * h.batter, true);
  if (h.brood && !h.shielded && !world.dawn) hatch(world, h);
}

/** Telegraphed attacks resolve when their timer runs out; an attacker's own telegraph vanishes if it dies. */
export function updateHazards(world, dt) {
  const list = world.hazards;
  let w = 0;
  for (let i = 0; i < list.length; i++) {
    const h = list[i];
    if (h.owner && h.owner.dead) continue;
    h.t -= dt;
    if (h.t > 0) { list[w++] = h; continue; }
    if (h.visualOnly) continue;
    if (h.kind === 'circle' && !h.firing) land(world, h);
    if (fireBeam(world, h, dt)) list[w++] = h;
  }
  list.length = w;
}

// Explosions and the map breaking: obstacles chip, collapse, topple onto what stands beside them and (fuel tanks, cars)
// chain-explode after a visible warning, so every big moment has a cause the player saw coming.
import { BASES, FAIRNESS, ENEMIES, DESTRUCTION, EXPLOSION as X, OBSTACLE_RULES } from '../../config/index.js';
import { fading } from '../../core/falloff.js';
import { dist2, norm, segDist } from '../../core/math.js';
import { blastPeople } from '../people.js';
import { damageObstacles, damageObstacle, goesOff } from '../terrain.js';
import { addHazard } from '../hazards.js';
import { shieldTop, wearShields } from '../shields.js';
import { nearestOn } from '../../core/gate.js';
import { partUnder } from './meet.js';
import { blastOurs } from './ownfire.js';
import { blastTide } from './tidal.js';
import { hitResidents } from '../residents.js';
import { damageTrains } from './trains.js';
import { blowShell, damageAlly, damageStructure, hurtPlayer } from './damage.js';

const CAREFUL = new Set(['ally', 'sentry', 'wing']);
/** Does whoever fired this leave tanks and cars alone that would go off beside the player? Our machines do; the player and the swarm do not. */
const careful = (owner) => CAREFUL.has(owner);

/**
 * Area explosion. own: the player called or fired it, and it hurts all of their side in full (ownfire.js). friendly: it came from that side without their call (can hurt the player, capped, and allies).
 * opts: {ap (penetration of a direct hit: it goes off on the body itself, which takes it whole; without one it goes through everything), apBlast (of the blast around it, for whoever stands beside; the same when left out), own, friendly, friendlyFrac (this blast's cap
 * on the player), knock, source, noSelf, spares (it does the machines on that side nothing), hitsStructures, owner and from (kill credit), struck (the machine it went off on, which has had its share)}.
 * blast: damage around it, where that is not what the body it goes off on takes (`damage`).
 * wear: the share of its damage that it wears the shield of a base by (without one BASES.shield.blast of what is around it; none of the swarm's own does); one that lies on a shield bursts up there.
 * fall: how it thins out toward its rim (core/falloff.js). size: how large it looks and sounds, and the mark it leaves, where that is not its radius.
 * lift: how high above the ground it bursts otherwise, where it met a body (sim/hull.js). That is for the eye: it hurts the same around it.
 * Every other explosion also damages the map. spareFuel: it leaves alone what would go off with it, as all does that our side fires or sets down without the player (`careful`).
 */
export function explode(world, x, y, radius, damage, opts = {}) {
  const knock = opts.knock ?? X.knock, ap = opts.ap ?? Infinity, apBlast = opts.apBlast ?? ap, fall = opts.fall ?? X.fall, fade = fading(fall), blast = opts.blast ?? damage;
  const harm = (d, direct) => (direct ? damage : blast * fade(d, radius)); // to one so far off
  const ours = opts.owner !== DESTRUCTION.envOwner, bySide = !!(opts.friendly || opts.own); // ours: not a tank or a car that nobody fired at
  world.forEnemiesNear(x, y, radius + X.reach, (e) => {
    if (e.dead || e === opts.struck) return;
    const { radius: body } = ENEMIES[e.type], rr = Math.max(radius + body * X.body, body + X.touch);
    const d2 = dist2(e.x, e.y, x, y);
    if (d2 > rr * rr) return;
    const d = Math.sqrt(d2);
    const [nx, ny] = d > 0.01 ? [(e.x - x) / d, (e.y - y) / d] : [0, 0];
    const direct = d <= body;
    blowShell(world, e, direct ? ap : apBlast, harm(d - body * X.body, direct), nx, ny, knock, opts.owner, opts.from, direct ? partUnder(e, x, y) : 'shell');
  });
  if (ours) blastTide(world, x, y, radius, blast, apBlast, fall, opts.owner ?? 'strike', opts.from);
  if (opts.own) blastOurs(world, x, y, radius, harm, opts);
  else if (opts.friendly && !opts.noSelf) {
    const p = world.player;
    const pr = radius + p.radius;
    if (dist2(p.x, p.y, x, y) < pr * pr) {
      const [nx, ny] = norm(p.x - x, p.y - y);
      hurtPlayer(world, damage, { friendly: true, friendlyFrac: opts.friendlyFrac, kx: nx * X.player.knock, ky: ny * X.player.knock });
    }
  }
  if (bySide) hitResidents(world, x, y, radius, ours ? 'strike' : 'blast');
  if (opts.friendly && !opts.own && !opts.spares) {
    damageTrains(world, x, y, radius, damage);
    for (const a of world.allies) {
      if (a.dead) continue;
      const d2 = dist2(a.x, a.y, x, y);
      if (d2 < (radius + X.ally.reach) ** 2) {
        const [nx, ny] = norm(a.x - x, a.y - y);
        damageAlly(world, a, harm(Math.sqrt(d2), d2 <= a.radius ** 2), { friendly: true, kx: nx * X.ally.knock, ky: ny * X.ally.knock });
      }
    }
  }
  blastPeople(world, x, y, radius, bySide && ours); // a car or a tank that goes up is no strike
  if (opts.hitsStructures) {
    for (const s of world.structures) {
      if (s.hp <= 0) continue;
      const at = nearestOn(s, x, y);
      if (dist2(at.x, at.y, x, y) < (radius + s.radius) ** 2) damageStructure(world, s, damage * X.structureFrac);
    }
  }
  const shield = ours ? shieldTop(world, x, y) : 0, lift = Math.max(shield, opts.lift ?? 0), size = opts.size ?? radius;
  world.events.emit('explosion', { x, y, radius: size, big: size > X.bigFrom, source: opts.source || 'strike', owner: opts.owner || 'strike', lift });
  if (ours) wearShields(world, [[x, y]], radius, opts.wear === undefined ? blast * BASES.shield.blast : damage * opts.wear, opts.owner);
  if (shield) return;
  if (size > X.scorch.from && lift < size * X.scorch.near) world.decals.push({ x, y, r: size * X.scorch.size });
  blastObstacles(world, x, y, radius, damage, opts.source || 'strike', { ...opts, spareFuel: opts.spareFuel ?? (ours && !opts.own && (!!opts.friendly || careful(opts.owner))) });
}

// ---------------------------------------------------------------- the map breaking

/** Explosion damage on every obstacle in a circle (terrain applies falloff and each kind's blast factor, or that for the player's own strikes); wreck what breaks. */
export function blastObstacles(world, x, y, r, amount, by, { own = false, fall, blast, spareFuel = false } = {}) {
  if (amount <= 0) return;
  for (const o of damageObstacles(world.map, x, y, r, amount, { by, own, fall, blast, spareFuel })) wreckObstacle(world, o, by);
}

/**
 * A shot or a body hit one obstacle at (x, y): wreck it if it broke (a tall one falls away from the hit), otherwise a
 * throttled chip event. source: 'bullet' (the kind's bullet factor) or 'raw'. What would go off stops the rounds of our own machines unharmed.
 */
export function hitObstacle(world, o, amount, by, x, y, source = 'bullet') {
  if (!(careful(by) && goesOff(o)) && damageObstacle(world.map, o, amount, { source, by, x, y })) {
    wreckObstacle(world, o, by);
    return;
  }
  const last = world.obstacleHits.get(o.id);
  if (last !== undefined && world.time - last < DESTRUCTION.hitEventGap) return;
  world.obstacleHits.set(o.id, world.time);
  world.events.emit('obstacleHit', { id: o.id, kind: o.kind, x, y, amount: Number.isFinite(o.maxHp) ? amount : 0 });
}

/** An obstacle was destroyed: announce the collapse, then queue its chain blast and its fall (both telegraphed). harmless: it only goes over, and does nothing to anybody or anything. */
export function wreckObstacle(world, o, by, { harmless = false } = {}) {
  world.stats.wrecked++;
  if (o.seals) world.holes++;
  const fall = o.topple && { dir: o.topple.dir, len: o.topple.len, t: Math.max(FAIRNESS.minTelegraph, DESTRUCTION.topple.time) };
  world.events.emit('collapse', {
    id: o.id, kind: o.kind, style: o.style, x: o.x, y: o.y, rot: o.rot, r: o.r, hw: o.hw, hh: o.hh, height: o.height,
    explosive: !!o.blast, stands: !!o.blast?.stands, topple: fall, by,
  });
  if (harmless) return;
  if (o.fuel) world.embers.push({ x: o.x, y: o.y, t: 0 });
  if (world.pendingBlasts.length >= DESTRUCTION.maxPending) return;
  if (o.blast) queueChain(world, o);
  if (fall) queueTopple(world, o, fall);
}

/** A fuel tank or car is about to go: a flashing warning circle, then the blast after its delay. */
function queueChain(world, o) {
  const b = o.blast;
  const hz = addHazard(world, { kind: 'circle', x: o.x, y: o.y, r: b.radius, t: b.delay, damage: 0, visualOnly: true, source: 'tank', big: true });
  world.events.emit('tankWarn', { id: o.id, x: o.x, y: o.y, kind: o.kind, t: hz.total, r: b.radius });
  world.pendingBlasts.push({ kind: 'chain', t: hz.total, x: o.x, y: o.y, radius: b.radius, damage: b.damage, obstacle: o.kind });
}

/** A tree or tower falls along topple.dir: the strip it will land on is marked while it tips over. */
function queueTopple(world, o, fall) {
  const T = DESTRUCTION.topple;
  const x2 = o.x + Math.cos(fall.dir) * fall.len, y2 = o.y + Math.sin(fall.dir) * fall.len;
  const w = Math.max(T.width, 2 * (o.r ?? Math.min(o.hw, o.hh)));
  addHazard(world, { kind: 'line', x: o.x, y: o.y, x2, y2, w, t: fall.t, damage: 0, visualOnly: true, source: 'topple' });
  world.pendingBlasts.push({ kind: 'topple', t: fall.t, x: o.x, y: o.y, x2, y2, w, obstacle: o.kind });
}

/** Damage along a fallen trunk: enemies (but for those that stride over everything, and fell most of them) and allies in the strip, the player capped like friendly fire, and the map. */
function landTopple(world, b) {
  const T = DESTRUCTION.topple, owner = DESTRUCTION.envOwner;
  const [dx, dy] = norm(b.x2 - b.x, b.y2 - b.y);
  const half = Math.hypot(b.x2 - b.x, b.y2 - b.y) / 2;
  const mx = (b.x + b.x2) / 2, my = (b.y + b.y2) / 2;
  const under = (o, r) => segDist(o.x, o.y, b.x, b.y, b.x2, b.y2) < b.w / 2 + r;
  world.forEnemiesNear(mx, my, half + b.w, (e) => {
    const { flying, strides, radius } = ENEMIES[e.type];
    if (!e.dead && !flying && !strides && under(e, radius)) blowShell(world, e, T.ap, T.damage, dx, dy, T.knock, owner);
  });
  const p = world.player;
  if (p.mode !== 'dropping' && under(p, p.radius)) hurtPlayer(world, T.damage * T.playerFrac, { friendly: true, kx: dx * T.knock, ky: dy * T.knock });
  for (const a of world.allies) if (!a.dead && under(a, a.radius)) damageAlly(world, a, T.damage, { friendly: true, kx: dx * T.knock, ky: dy * T.knock });
  world.events.emit('impact', { x: b.x2, y: b.y2, r: b.w, source: 'topple', kind: b.obstacle });
  blastObstacles(world, b.x2, b.y2, b.w, T.obstacleDamage, 'topple');
}

/** How each queued event resolves when its timer runs out. */
const LAND = {
  chain(world, b) {
    world.events.emit('chainBlast', { x: b.x, y: b.y, radius: b.radius, kind: b.obstacle });
    explode(world, b.x, b.y, b.radius, b.damage, {
      ap: DESTRUCTION.chainAp, friendly: true, knock: DESTRUCTION.chainKnock, source: 'chain', owner: DESTRUCTION.envOwner,
    });
  },
  topple: landTopple,
};

/** Count down queued chain blasts and falling towers; links they trigger join the queue. */
export function updatePendingBlasts(world, dt) {
  const list = world.pendingBlasts;
  const n = list.length;
  let w = 0;
  for (let i = 0; i < n; i++) {
    const b = list[i];
    b.t -= dt;
    if (b.t > 0) list[w++] = b;
    else LAND[b.kind](world, b);
  }
  for (let i = n; i < list.length; i++) list[w++] = list[i]; // links queued while resolving
  list.length = w;
}

/** The fires of burnt-out cars (OBSTACLE_RULES.embers): what walks through them burns. */
export function updateEmbers(world, dt) {
  const { r, life, dps, ap, every } = OBSTACLE_RULES.embers;
  for (const f of world.embers) {
    f.t += dt;
    if (Math.floor(f.t / every) === Math.floor((f.t - dt) / every)) continue;
    world.forEnemiesNear(f.x, f.y, r, (e) => {
      if (!e.dead && !ENEMIES[e.type].flying && dist2(e.x, e.y, f.x, f.y) < r * r) blowShell(world, e, ap, dps * every, 0, 0, 0, DESTRUCTION.envOwner);
    });
  }
  if (world.embers.length && world.embers[0].t > life) world.embers.shift();
}

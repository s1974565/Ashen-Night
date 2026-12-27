// Explosions and the map breaking: obstacles chip, collapse, topple onto what stands beside them and (fuel tanks, cars)
// chain-explode after a visible warning, so every big moment has a cause the player saw coming.
import { ARMOR, BASES, FAIRNESS, ENEMIES, DESTRUCTION, EXPLOSION as X } from '../../config/index.js';
import { dist2, norm, segDist } from '../../core/math.js';
import { damageObstacles, damageObstacle } from '../terrain.js';
import { addHazard } from '../hazards.js';
import { shieldTop, wearShields } from '../shields.js';
import { nearestX } from '../sites.js';
import { blowShell, damageAlly, damageStructure, hurtPlayer } from './damage.js';

/** Share of a blast's damage left at distance d from its middle, `rim` being where it ends. */
const fade = (d, rim) => 1 - X.falloff * Math.min(1, d / rim);

/**
 * Area explosion. friendly=true means it came from the player's side (can hurt the player, capped).
 * opts: {ap (penetration, a level less toward the rim; without one it goes through everything), friendly, friendlyFrac (this blast's cap
 * on the player), knock, source, noSelf, hitsStructures, owner and from (kill credit), rocket (it was one: ENEMIES[type].rockets)}.
 * wear: the share of its damage that it wears the shield of a base by (none of the swarm's own does); one that lies on a shield bursts up there.
 * lift: how high above the ground it bursts otherwise, where it met a body (sim/hull.js). That is for the eye: it hurts the same around it.
 * Every other explosion also damages the map.
 */
export function explode(world, x, y, radius, damage, opts = {}) {
  const knock = opts.knock ?? X.knock, ap = opts.ap ?? Infinity;
  world.forEnemiesNear(x, y, radius + X.reach, (e) => {
    if (e.dead) return;
    const { radius: body, rockets = 1 } = ENEMIES[e.type], rr = Math.max(radius + body * X.body, body + X.touch);
    const d2 = dist2(e.x, e.y, x, y);
    if (d2 > rr * rr) return;
    const d = Math.sqrt(d2);
    const [nx, ny] = d > 0.01 ? [(e.x - x) / d, (e.y - y) / d] : [0, 0];
    blowShell(world, e, d - body > radius * ARMOR.rim.from ? ap - ARMOR.rim.less : ap, damage * fade(d, rr) * (opts.rocket ? rockets : 1), nx, ny, knock, opts.owner, opts.from);
  });
  if (opts.friendly && !opts.noSelf) {
    const p = world.player;
    const pr = radius + p.radius;
    if (dist2(p.x, p.y, x, y) < pr * pr) {
      const [nx, ny] = norm(p.x - x, p.y - y);
      hurtPlayer(world, damage, { friendly: true, friendlyFrac: opts.friendlyFrac, kx: nx * X.player.knock, ky: ny * X.player.knock });
    }
  }
  if (opts.friendly) {
    for (const a of world.allies) {
      if (a.dead) continue;
      const d2 = dist2(a.x, a.y, x, y);
      if (d2 < (radius + X.ally.reach) ** 2) {
        const [nx, ny] = norm(a.x - x, a.y - y);
        damageAlly(world, a, damage * fade(Math.sqrt(d2), radius), { friendly: true, kx: nx * X.ally.knock, ky: ny * X.ally.knock });
      }
    }
  }
  if (opts.hitsStructures) {
    for (const s of world.structures) {
      if (s.hp > 0 && dist2(nearestX(s, x), s.y, x, y) < (radius + s.radius) ** 2) damageStructure(world, s, damage * X.structureFrac);
    }
  }
  const ours = opts.owner !== DESTRUCTION.envOwner, shield = ours ? shieldTop(world, x, y) : 0, lift = Math.max(shield, opts.lift ?? 0);
  world.events.emit('explosion', { x, y, radius, big: radius > X.bigFrom, source: opts.source || 'strike', owner: opts.owner || 'strike', lift });
  if (ours) wearShields(world, x, y, radius, damage * (opts.wear ?? BASES.shield.blast), opts.owner);
  if (shield) return;
  if (radius > X.scorch.from && lift < radius * X.scorch.near) world.decals.push({ x, y, r: radius * X.scorch.size });
  blastObstacles(world, x, y, radius, damage, opts.source || 'strike');
}

// ---------------------------------------------------------------- the map breaking

/** Explosion damage on every obstacle in a circle (terrain applies falloff and each kind's blast factor); wreck what breaks. */
export function blastObstacles(world, x, y, r, amount, by) {
  if (amount <= 0) return;
  for (const o of damageObstacles(world.map, x, y, r, amount, { by })) wreckObstacle(world, o, by);
}

/**
 * A shot or a body hit one obstacle at (x, y): wreck it if it broke (a tall one falls away from the hit), otherwise a
 * throttled chip event. source: 'bullet' (the kind's bullet factor) or 'raw'.
 */
export function hitObstacle(world, o, amount, by, x, y, source = 'bullet') {
  if (damageObstacle(world.map, o, amount, { source, by, x, y })) {
    wreckObstacle(world, o, by);
    return;
  }
  const last = world.obstacleHits.get(o.id);
  if (last !== undefined && world.time - last < DESTRUCTION.hitEventGap) return;
  world.obstacleHits.set(o.id, world.time);
  world.events.emit('obstacleHit', { id: o.id, kind: o.kind, x, y, amount: Number.isFinite(o.maxHp) ? amount : 0 });
}

/** An obstacle was destroyed: announce the collapse, then queue its chain blast and its fall (both telegraphed). */
export function wreckObstacle(world, o, by) {
  world.stats.wrecked++;
  const fall = o.topple && { dir: o.topple.dir, len: o.topple.len, t: Math.max(FAIRNESS.minTelegraph, DESTRUCTION.topple.time) };
  world.events.emit('collapse', {
    id: o.id, kind: o.kind, style: o.style, x: o.x, y: o.y, rot: o.rot, r: o.r, hw: o.hw, hh: o.hh, height: o.height,
    explosive: !!o.blast, topple: fall, by,
  });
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

/** Damage along a fallen trunk: enemies and allies in the strip, the player capped like friendly fire, and the map. */
function landTopple(world, b) {
  const T = DESTRUCTION.topple, owner = DESTRUCTION.envOwner;
  const [dx, dy] = norm(b.x2 - b.x, b.y2 - b.y);
  const half = Math.hypot(b.x2 - b.x, b.y2 - b.y) / 2;
  const mx = (b.x + b.x2) / 2, my = (b.y + b.y2) / 2;
  const under = (o, r) => segDist(o.x, o.y, b.x, b.y, b.x2, b.y2) < b.w / 2 + r;
  world.forEnemiesNear(mx, my, half + b.w, (e) => {
    if (!e.dead && !ENEMIES[e.type].flying && under(e, ENEMIES[e.type].radius)) blowShell(world, e, T.ap, T.damage, dx, dy, T.knock, owner);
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
  lightning(world, b) {
    world.events.emit('lightning', { x: b.x, y: b.y, phase: 'strike', r: b.radius });
    explode(world, b.x, b.y, b.radius, b.damage, { ap: b.ap, friendly: true, knock: b.knock, source: 'lightning', owner: DESTRUCTION.envOwner });
  },
};

/** Count down queued chain blasts, falling towers and lightning; links they trigger join the queue. */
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

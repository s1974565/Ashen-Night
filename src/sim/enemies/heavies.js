// The big ones: the charger, the hives that breed, the colossus and the giant.
import { ENEMY_AI as AI } from '../../config/index.js';
import { TAU } from '../../core/math.js';
import { addHazard, cancelHazards } from '../hazards.js';
import { lob, ram } from './attacks.js';
import { handful, restState, roll, roomLeft, setState, spawnEnemy } from './body.js';
import { chase } from './fodder.js';
import { seen, steer } from './senses.js';

export function charger(world, e, def) {
  if (e.state === 'move') {
    chase(world, e, def);
    if (e.cd <= 0 && seen.ok && seen.d < def.triggerRange) startCharge(world, e, def);
  } else if (e.state === 'windup') {
    steer.x = e.dirX;
    steer.y = e.dirY;
    steer.speed = 0;
    if (e.st <= 0) {
      setState(e, 'dash', def.dashTime);
      e.facing = Math.atan2(e.dirY, e.dirX);
      e.vx = e.dirX * def.dashSpeed;
      e.vy = e.dirY * def.dashSpeed;
      e.hits.length = 0;
      e.blocked = null;
      world.events.emit('charge', { x: e.x, y: e.y, enemy: e.type, phase: 'dash' });
    }
  } else if (e.state === 'dash') {
    steer.x = e.dirX;
    steer.y = e.dirY;
    steer.speed = def.dashSpeed / def.speed;
    ram(world, e, def, def.dashDamage, def.knock);
    if (e.blocked) {
      setState(e, 'stagger', def.wallStun);
      world.events.emit('impact', { x: e.x, y: e.y, r: def.radius, source: 'charge' });
    } else if (e.st <= 0) setState(e, 'recover', def.recover);
  } else {
    steer.speed = def.recoverSpeed; // recover or stagger
    if (e.st <= 0) { setState(e, 'move'); e.cd = roll(world, def.cooldown); }
  }
}

function startCharge(world, e, def) {
  e.dirX = seen.ux;
  e.dirY = seen.uy;
  const L = def.dashSpeed * def.dashTime;
  const hz = addHazard(world, { kind: 'line', x: e.x, y: e.y, x2: e.x + e.dirX * L, y2: e.y + e.dirY * L,
    w: def.radius * 2.2, t: def.windup, damage: 0, visualOnly: true, owner: e, source: 'charge' });
  setState(e, 'windup', hz.total);
  world.events.emit('charge', { x: e.x, y: e.y, enemy: e.type, phase: 'windup' });
}

/** Machines breed and call for more only by night, and while the field has room. */
const mayBreed = (world) => !world.dawn && roomLeft(world) > 0;

export function spawner(world, e, def, dt) {
  if (!def.static) chase(world, e, def);
  if (e.state === 'spawn' && e.st <= 0) setState(e, restState(def));
  e.spawnT -= dt;
  if (e.spawnT > 0 || !mayBreed(world)) return;
  e.spawnT = (def.spawnEvery * e.breed) / (world.diff.count * world.swarm); // slower on easier difficulties and in a base's core
  spawnRing(world, e, def, def.spawnCount, e.brood ?? def.spawnMix, def.spawnType);
  setState(e, 'spawn', AI.pulseAnim);
}

function spawnRing(world, e, def, most, mix, type) {
  const r = def.radius + AI.spawnRingGap, count = Math.min(most, roomLeft(world));
  for (let k = 0; k < count; k++) {
    const a = (k / count + world.rng.next() * 0.2) * TAU;
    spawnEnemy(world, mix ? world.rng.weighted(mix) : type, e.x + Math.cos(a) * r, e.y + Math.sin(a) * r, { march: def.sendsPacks });
  }
  world.events.emit('summon', { x: e.x, y: e.y, enemy: e.type, n: count });
}

/** Where the slam comes down: around the body, or (slam.at) under the foot it rears up ahead and to its left. */
function slamSpot(e, { at: [ahead, left] = [0, 0] }) {
  const c = Math.cos(e.facing), s = Math.sin(e.facing);
  return [e.x + c * ahead + s * left, e.y + s * ahead - c * left];
}

/** The attacks of a boss, in the order it prefers them. Each: may it (world, e, attack) and what it does -> {state, t}. */
const BOSS_ATTACKS = {
  slam: {
    may: (world, e, a) => !!e.siege || seen.d < a.range,
    go(world, e, a) {
      const [x, y] = slamSpot(e, a);
      return addHazard(world, { kind: 'circle', x, y, r: a.radius, t: a.windup, damage: a.damage, batter: a.batter, owner: e, source: 'slam', big: true }).total;
    },
  },
  beam: {
    may: (world, e, a) => seen.d > a.minRange && seen.d < a.range,
    go(world, e, a) {
      const hz = addHazard(world, { kind: 'line', x: e.x, y: e.y, x2: e.x + seen.ux * a.range, y2: e.y + seen.uy * a.range,
        w: a.width, t: a.windup, active: a.time, dps: a.dps, owner: e, source: 'beam' });
      return hz.total + a.time;
    },
  },
  barrage: {
    may: (world, e, a) => seen.d < a.range,
    go(world, e, a) {
      for (let k = 0; k < a.count; k++) {
        const ang = world.rng.next() * TAU, r = k === 0 ? 0 : world.rng.next() * a.scatter;
        lob(world, e, seen.x + Math.cos(ang) * r, seen.y + Math.sin(ang) * r, a.splash, a.delay + k * a.stagger, a.damage, 'barrage');
      }
      return a.cast;
    },
  },
  summon: {
    may: mayBreed,
    go(world, e, a, def) {
      spawnRing(world, e, def, handful(world, a.count), a.mix, null);
      return a.cast;
    },
  },
};

/** The colossus and the giant: `walk` them where they want to go (at the player) and use whichever attack is ready and fits. */
export function boss(world, e, def, dt, walk = chase) {
  const mult = e.hp < e.maxHp * def.enrage.below ? def.enrage.cooldownMult : 1;
  for (const k in e.cds) e.cds[k] -= dt * e.slow;
  if (e.state !== 'move') {
    steer.speed = 0;
    if (e.st <= 0) setState(e, 'move');
    return;
  }
  walk(world, e, def);
  if (!seen.ok) return;
  for (const id in BOSS_ATTACKS) {
    const attack = BOSS_ATTACKS[id], a = def[id];
    if (!a || e.cds[id] > 0 || !attack.may(world, e, a)) continue;
    e.cds[id] = a.cooldown * mult;
    setState(e, id, attack.go(world, e, a, def));
    return;
  }
}

/** Dawn sends the giant home: it lets go of the player and walks off over the nearest border. */
export function walkOff(world, e, def) {
  const { w, h } = world.arena;
  if (e.state !== 'leave') {
    cancelHazards(world, e);
    setState(e, 'leave');
    e.abroad = true; // the border does not stop it
    world.events.emit('titanLeave', { x: e.x, y: e.y });
  }
  const sides = [[e.x, -1, 0], [w - e.x, 1, 0], [e.y, 0, -1], [h - e.y, 0, 1]];
  const [, x, y] = sides.reduce((a, b) => (b[0] < a[0] ? b : a));
  steer.x = x;
  steer.y = y;
  steer.speed = def.leave;
}

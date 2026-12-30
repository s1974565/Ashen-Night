// The energy shields over the swarm's large bases, over the mother of its nests and over the gates of its walls (world.shielded: who has one, `base` below; base.shield, BASES.shield): a dome that stands until the player's side
// has shot it down, and never comes back. Its own fire and its machines pass through it; rounds and blasts from outside end on it and wear it, what stands in it
// is out of their reach, and nobody of the player's side gets in.
// base.shield: as in sim/domehull.js, which wears it and lets it recover, and {locked (nothing wears it), touchT, foughtAt (when the player or a strike last hit it, or it lost a furnace)}, null where none stands (any more).
// Events: shieldWear {id, x, y, z (where it was met), owner, amount, left (share of its hp), locked}, shieldTouch {id, x, y, z}: the player
// leans on it, shieldDown {id, name, size, x, y, r, h}.
import { BASES, ENEMIES } from '../config/index.js';
import { beside, covers, pointOn, pushOut, reachAt, sideAt, topAt } from '../core/dome.js';
import { domeLeft, makeDome, wearHull } from './domehull.js';
import { clamp } from '../core/math.js';
import { heightAt } from './terrain.js';

const S = BASES.shield;

/** base: {id, name, size, x, y, state (guns go for the shield of an 'active' one by themselves), def.shield {r, h, hp, mends, back (how far north of it the middle lies)}} */
export function raiseShield(world, base) {
  const { hp, back = 0, ...shape } = base.def.shield;
  base.shield = { ...makeDome(world, { x: base.x, y: base.y - back, ...shape, hp: hp * world.diff.enemyHp }), locked: false, touchT: 0, foughtAt: -Infinity };
  world.shielded.push(base);
}

/** The base whose shield covers (x, y): at the absolute height z, or anywhere under it. Undefined: none. */
export const shieldOver = (world, x, y, z = -Infinity) =>
  world.shielded.find(({ shield }) => shield && covers(shield, x, y, z));

/** How high shield s stands over (x, y). */
const topOver = (s, x, y) => topAt(s, Math.hypot(x - s.x, y - s.y));

/** How high above the ground the shield over (x, y) stands there, 0 without one. */
export function shieldTop(world, x, y) {
  const base = shieldOver(world, x, y);
  return base ? Math.max(0, topOver(base.shield, x, y) - heightAt(world.map, x, y)) : 0;
}

const STEPS = 6; // halvings to find where a way enters a shield
const ENTRY = { base: null, at: 0 };

/** Where the way from (x, y, z) along (dx, dy, dz) enters a shield: the shared {base, at (share of the way)}, or null. Heights are absolute. */
export function shieldEntry(world, x, y, z, dx, dy, dz) {
  const base = shieldOver(world, x + dx, y + dy, z + dz);
  if (!base || shieldOver(world, x, y, z)) return null;
  let lo = 0, hi = 1;
  for (let i = 0; i < STEPS; i++) {
    const mid = (lo + hi) / 2;
    if (shieldOver(world, x + dx * mid, y + dy * mid, z + dz * mid)) hi = mid; else lo = mid;
  }
  ENTRY.base = base;
  ENTRY.at = lo;
  return ENTRY;
}

const covered = (world, e) => {
  const base = shieldOver(world, e.x, e.y);
  return !!base && heightAt(world.map, e.x, e.y) + e.z + ENEMIES[e.type].height < topOver(base.shield, e.x, e.y);
};

/** Does it live off furnaces that still burn (def.takes: BREACH.sizes)? It is too strong to be shot down as long as they do. */
const isFed = ({ def, furnaces }) => !!def.takes && furnaces.some((f) => !f.dead);

/** Does such a shield stop a shot from (x, y, z) at (x2, y2, z2)? Heights are absolute. */
export function lostOnShield(world, x, y, z, x2, y2, z2) {
  return world.shielded.some((base) => {
    if (!isFed(base)) return false;
    const { shield: s } = base, dx = x2 - x, dy = y2 - y, t = clamp(((s.x - x) * dx + (s.y - y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    return covers(s, x + dx * t, y + dy * t, z + (z2 - z) * t) || covers(s, x2, y2, z2);
  });
}

/** Whoever stands in a shield up to its head is out of reach for the player's side. */
export function shelter(world) {
  if (world.shielded.length) for (const e of world.enemies) e.sheltered = covered(world, e);
}

/** A shield is gone, shot down or with its base. */
export function dropShield(world, base) {
  base.shield = null;
  world.shielded = world.shielded.filter((b) => b !== base);
  for (const e of world.enemies) e.sheltered = e.sheltered && covered(world, e); // by another one
}

/** Wear a base's shield by `amount`, met at (x, y, z); the last of it brings it down. */
export function wearShield(world, base, amount, x, y, z, owner = 'strike') {
  const { id, name, size, shield } = base, { r, h, locked } = shield, spent = !locked && wearHull(world, shield, amount);
  if (!locked) {
    base.alarm = true;
    if (owner === 'player' || owner === 'strike') shield.foughtAt = world.time;
  }
  world.events.emit('shieldWear', { id, x, y, z, owner, amount, left: domeLeft(shield), locked });
  if (!spent) return;
  dropShield(world, base);
  world.events.emit('shieldDown', { id, name, size, x: shield.x, y: shield.y, r, h });
}

/** What fed it, at {x, y}, dies: `share` of its full strength goes at once, whether anything wears it or not, and for good. */
export function takeShare(world, base, share, { x, y }) {
  const { shield } = base;
  shield.most = Math.max(0, shield.most - shield.maxHp * share);
  wearShield(world, base, shield.maxHp * share, ...sideAt(shield, x, y, S.fed), 'env');
}

/** Wear every shield that one of the circles at `places` [[x, y]] touches, once: where that lies on it, or at the nearest point of its foot. */
export function wearShields(world, places, radius, amount, owner) {
  for (const base of world.shielded) {
    const { shield } = base, on = shield && places.find(([x, y]) => Math.hypot(x - shield.x, y - shield.y) < shield.r + radius);
    if (on) wearShield(world, base, amount, ...pointOn(shield, ...on), owner);
  }
}

/** The point `gap` off the shield that (x, y) lies in or too near to, straight out from its middle: [x, y]. */
export function clearOfShields(world, x, y, gap = S.clear) {
  for (const { shield } of world.shielded) if (shield && Math.hypot(x - shield.x, y - shield.y) < shield.r + gap) return beside(shield, x, y, shield.r + gap);
  return [x, y];
}

/** Nobody of the player's side gets into a shield: push body b (radius r, its feet at the absolute height z) back out. Returns the base it ran into. */
export function heldAtShield(world, b, r, z = -Infinity) {
  for (const base of world.shielded) {
    const { shield } = base;
    if (!shield) continue;
    const rim = reachAt(shield, z), deep = rim && rim + r - Math.hypot(b.x - shield.x, b.y - shield.y);
    if (deep <= 0) continue;
    pushOut(shield, b, Math.min(deep, S.push));
    return base;
  }
}

/** The player runs into one: a spark now and then. */
export function leanOnShield(world, p, z, dt) {
  for (const { shield } of world.shielded) if (shield) shield.touchT -= dt;
  const base = heldAtShield(world, p, p.radius, z), s = base?.shield;
  if (!s || s.touchT > 0) return;
  s.touchT = S.touch;
  const [x, y] = beside(s, p.x, p.y, s.r);
  world.events.emit('shieldTouch', { id: base.id, x, y, z: z + p.radius });
}

/**
 * Something to shoot at for guns that find no machine they can hurt: the nearest point of a shield within `range` of (x, y), in the shape of an
 * enemy. Only of a base that is awake, or guns would start its fight, and of none that its furnaces feed (`asleep`, `lit`: of these too). open(x, y): can it be hit there? Undefined: none.
 */
export function shieldMark(world, x, y, range, { asleep = false, lit = false, open = () => true } = {}) {
  for (const base of world.shielded) {
    const { id, shield, state } = base;
    if (!shield || shield.locked || !(asleep || state === 'active') || (isFed(base) && !lit)) continue;
    const { x: x0, y: y0 } = shield, d = Math.hypot(x - x0, y - y0), k = d > 0 ? Math.min(1, (shield.r - 1) / d) : 1;
    const at = { x: x0 + (x - x0) * k, y: y0 + (y - y0) * k };
    if (d - shield.r > range || !open(at.x, at.y)) continue;
    return { id, type: 'mite', ...at, z: 0, vx: 0, vy: 0, hp: shield.hp, bare: 0,
      get dead() { return base.shield !== shield; } };
  }
}

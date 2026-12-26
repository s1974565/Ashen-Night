// The energy shields over the swarm's large bases (base.shield, BASES.shield): a dome of fixed strength that stands until the player's side
// has shot it down. Its own fire and its machines pass through it; rounds and blasts from outside end on it and wear it, what stands in it
// is out of their reach, and nobody of the player's side gets in.
// base.shield: {r (at its foot), h, ground (height it stands at), hp, maxHp, locked (nothing wears it), touchT}, null where none stands (any more).
// Events: shieldWear {id, x, y, z (where it was met), owner, amount, left (share of its hp), locked}, shieldTouch {id, x, y, z}: the player
// leans on it, shieldDown {id, name, size, x, y, r, h}.
import { BASES, ENEMIES } from '../config/index.js';
import { clamp, dist2 } from '../core/math.js';
import { heightAt } from './terrain.js';

const S = BASES.shield;

export function raiseShield(world, base) {
  const { r, h, hp } = base.def.shield, full = hp * world.diff.enemyHp;
  base.shield = { r, h, ground: heightAt(world.map, base.x, base.y), hp: full, maxHp: full, locked: false, touchT: 0 };
}

/** How far a shield reaches from its middle at the absolute height z. */
const reachAt = ({ r, h, ground }, z) => r * Math.sqrt(1 - clamp((z - ground) / h, 0, 1) ** 2);

/** How high (absolute) it stands over a point d from its middle. */
const topAt = ({ r, h, ground }, d) => ground + h * Math.sqrt(1 - Math.min(1, d / r) ** 2);

/** The base whose shield covers (x, y): at the absolute height z, or anywhere under it. Undefined: none. */
export const shieldOver = (world, x, y, z = -Infinity) =>
  world.bases.find(({ x: bx, y: by, shield }) => shield && dist2(x, y, bx, by) < reachAt(shield, z) ** 2);

/** How high above the ground the shield over (x, y) stands there, 0 without one. */
export function shieldTop(world, x, y) {
  const base = shieldOver(world, x, y);
  return base ? Math.max(0, topAt(base.shield, Math.hypot(x - base.x, y - base.y)) - heightAt(world.map, x, y)) : 0;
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
  return !!base && heightAt(world.map, e.x, e.y) + e.z + ENEMIES[e.type].height < topAt(base.shield, Math.hypot(e.x - base.x, e.y - base.y));
};

/** Whoever stands in a shield up to its head is out of reach for the player's side. */
export function shelter(world) {
  if (world.bases.some((base) => base.shield)) for (const e of world.enemies) e.sheltered = covered(world, e);
}

/** A shield is gone, shot down or with its base. */
export function dropShield(world, base) {
  base.shield = null;
  for (const e of world.enemies) e.sheltered = false; // those of another base are covered again within the step
}

/** Wear a base's shield by `amount`, met at (x, y, z); the last of it brings it down. */
export function wearShield(world, base, amount, x, y, z, owner = 'strike') {
  const { id, name, size, shield } = base, { r, h, maxHp, locked } = shield;
  if (!locked) {
    shield.hp = Math.max(0, shield.hp - amount);
    base.alarm = true;
  }
  world.events.emit('shieldWear', { id, x, y, z, owner, amount, left: shield.hp / maxHp, locked });
  if (shield.hp > 0) return;
  dropShield(world, base);
  world.events.emit('shieldDown', { id, name, size, x: base.x, y: base.y, r, h });
}

/** Wear every shield that a circle at (x, y) touches: where it lies on one, or at the nearest point of its foot. */
export function wearShields(world, x, y, radius, amount, owner) {
  for (const base of world.bases) {
    const { shield } = base, d = Math.hypot(x - base.x, y - base.y);
    if (!shield || d >= shield.r + radius) continue;
    const k = Math.min(1, shield.r / Math.max(d, 1e-6));
    wearShield(world, base, amount, base.x + (x - base.x) * k, base.y + (y - base.y) * k, topAt(shield, d), owner);
  }
}

/** The point `gap` off the shield that (x, y) lies in or too near to, straight out from its middle: [x, y]. */
export function clearOfShields(world, x, y, gap = S.clear) {
  for (const base of world.bases) {
    const d = Math.hypot(x - base.x, y - base.y), rim = base.shield && base.shield.r + gap;
    if (!base.shield || d >= rim) continue;
    const ux = d > 1 ? (x - base.x) / d : 0, uy = d > 1 ? (y - base.y) / d : 1;
    return [base.x + ux * rim, base.y + uy * rim];
  }
  return [x, y];
}

/** Nobody of the player's side gets into a shield: push body b (radius r, its feet at the absolute height z) back out. Returns the base it ran into. */
export function heldAtShield(world, b, r, z = -Infinity) {
  for (const base of world.bases) {
    if (!base.shield) continue;
    const dx = b.x - base.x, dy = b.y - base.y, d = Math.hypot(dx, dy), rim = reachAt(base.shield, z), deep = rim && rim + r - d;
    if (deep <= 0) continue;
    const step = Math.min(deep, S.push);
    b.x += (d > 1 ? dx / d : 0) * step;
    b.y += (d > 1 ? dy / d : 1) * step;
    return base;
  }
}

/** The player runs into one: a spark now and then. */
export function leanOnShield(world, p, z, dt) {
  for (const { shield } of world.bases) if (shield) shield.touchT -= dt;
  const base = heldAtShield(world, p, p.radius, z);
  if (!base || base.shield.touchT > 0) return;
  base.shield.touchT = S.touch;
  const d = Math.hypot(p.x - base.x, p.y - base.y) || 1, k = base.shield.r / d;
  world.events.emit('shieldTouch', { id: base.id, x: base.x + (p.x - base.x) * k, y: base.y + (p.y - base.y) * k, z: z + p.radius });
}

/**
 * Something to shoot at for guns that find no machine they can hurt: the nearest point of a shield within `range` of (x, y), in the shape of an
 * enemy. Only of a base that is awake, or guns would start its fight (`any`: of a sleeping one too). Undefined: none.
 */
export function shieldMark(world, x, y, range, any = false) {
  for (const base of world.bases) {
    const { id, shield, state } = base, d = Math.hypot(x - base.x, y - base.y);
    if (!shield || shield.locked || !(any || state === 'active') || d - shield.r > range) continue;
    const k = d > 0 ? Math.min(1, (shield.r - 1) / d) : 1;
    return { id, type: 'mite', x: base.x + (x - base.x) * k, y: base.y + (y - base.y) * k, z: 0, vx: 0, vy: 0, hp: shield.hp, shed: 0, bare: 0,
      get dead() { return base.shield !== shield; } };
  }
}

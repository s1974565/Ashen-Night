import type { Pair, Owner, Player, Enemy, ShieldMark, Shield, Shielded, Inside, World } from './types.ts';
import type { Point } from '../core/math.ts';
// The energy shields over the swarm's large bases, over the mother of its nests and over the gates of its walls (world.shielded: who has one, `base` below; base.shield, BASES.shield): a dome that stands until the player's side
// has shot it down, and never comes back. Its own fire and its machines pass through it; rounds and blasts from outside end on it and wear it, what stands in it
// is out of their reach, and nobody of the player's side gets in.
// base.shield: as in sim/domehull.ts, which wears it and lets it recover, and {locked (nothing wears it), touchT, foughtAt (when the player or a strike last hit it, or it lost a furnace)}, null where none stands (any more).
// Events: shieldWear {id, x, y, z (where it was met), owner, amount, left (share of its hp), locked}, shieldTouch {id, x, y, z}: the player
// leans on it, shieldDown {id, name, size, x, y, r, h}.
import { BASES, ENEMIES } from '../config/index.ts';
import { beside, covers, pointOn, pushOut, reachAt, sideAt, topAt } from '../core/battle/dome.ts';
import { domeLeft, makeDome, wearHull } from './domehull.ts';
import { clamp } from '../core/math.ts';
import { heightAt } from './terrain.ts';

const SHIELD = BASES.shield;

/** base: {id, name, size, x, y, state (guns go for the shield of an 'active' one by themselves), def.shield {r, h, hp, mends, back (how far north of it the middle lies)}} */
export function raiseShield(world: World, base: Shielded) {
  const spec: { hp: number; back?: number; r: number; h: number } | undefined = base.def.shield;
  if (!spec) throw new Error('Cannot raise a shield without a shield definition');
  const { hp, back = 0, ...shape } = spec;
  base.shield = { ...makeDome(world, { x: base.x, y: base.y - back, ...shape, hp: hp * world.diff.enemyHp }), locked: false, touchT: 0, foughtAt: -Infinity };
  world.shielded.push(base);
  return base.shield;
}

/** The base whose shield covers (x, y): at the absolute height z, or anywhere under it. Undefined: none. */
export const shieldOver = (world: World, worldX: number, worldY: number, height = -Infinity) =>
  world.shielded.find((base): base is ProtectedSite => !!base.shield && covers(base.shield, worldX, worldY, height));

/** How high shield s stands over (x, y). */
const topOver = (shield: Shield, worldX: number, worldY: number) => topAt(shield, Math.hypot(worldX - shield.x, worldY - shield.y));

/** How high above the ground the shield over (x, y) stands there, 0 without one. */
export function shieldTop(world: World, worldX: number, worldY: number) {
  const base = shieldOver(world, worldX, worldY);
  return base ? Math.max(0, topOver(base.shield, worldX, worldY) - heightAt(world.map, worldX, worldY)) : 0;
}

const STEPS = 6; // halvings to find where a way enters a shield
export type ProtectedSite = Shielded & { shield: Shield };
let entry: { base: ProtectedSite; at: number } | undefined;

/** Where the way from (x, y, z) along (dx, dy, dz) enters a shield: the shared {base, at (share of the way)}, or null. Heights are absolute. */
export function shieldEntry(world: World, worldX: number, worldY: number, height: number, dx: number, dy: number, dz: number) {
  const base = shieldOver(world, worldX + dx, worldY + dy, height + dz);
  if (!base || shieldOver(world, worldX, worldY, height)) return null;
  let lo = 0, hi = 1;
  for (let index = 0; index < STEPS; index++) {
    const mid = (lo + hi) / 2;
    if (shieldOver(world, worldX + dx * mid, worldY + dy * mid, height + dz * mid)) hi = mid; else lo = mid;
  }
  entry ??= { base, at: lo };
  entry.base = base;
  entry.at = lo;
  return entry;
}

const covered = (world: World, enemy: Enemy) => {
  const base = shieldOver(world, enemy.x, enemy.y);
  return !!base && heightAt(world.map, enemy.x, enemy.y) + enemy.z + ENEMIES[enemy.type].height < topOver(base.shield, enemy.x, enemy.y);
};

/** Does it live off furnaces that still burn (def.takes: BREACH.sizes)? It is too strong to be shot down as long as they do. */
const isFed = ({ def, furnaces }: Shielded) => 'takes' in def && !!def.takes && !!furnaces && furnaces.some((furnace) => !furnace.dead);

/** Does such a shield stop a shot from (x, y, z) at (x2, y2, z2)? Heights are absolute. */
export function lostOnShield(world: World, worldX: number, worldY: number, height: number, x2: number, y2: number, z2: number) {
  return world.shielded.some((base) => {
    const { shield } = base;
    if (!shield || !isFed(base)) return false;
    const dx = x2 - worldX, dy = y2 - worldY, fraction = clamp(((shield.x - worldX) * dx + (shield.y - worldY) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    return covers(shield, worldX + dx * fraction, worldY + dy * fraction, height + (z2 - height) * fraction) || covers(shield, x2, y2, z2);
  });
}

/** Whoever stands in a shield up to its head is out of reach for the player's side. */
export function shelter(world: World) {
  for (const site of world.shielded) {
    if ('generator' in site && (site.generator.dead || site.parent.core.dead)) dropShield(world, site);
  }
  if (world.shielded.length) for (const enemy of world.enemies) enemy.sheltered = covered(world, enemy);
}

/** A shield is gone, shot down or with its base. */
export function dropShield(world: World, base: Shielded) {
  base.shield = null;
  world.shielded = world.shielded.filter((shielded) => shielded !== base);
  for (const enemy of world.enemies) enemy.sheltered = enemy.sheltered && covered(world, enemy); // by another one
}

/** Wear a base's shield by `amount`, met at (x, y, z); the last of it brings it down. */
export function wearShield(world: World, base: Shielded, amount: number, worldX: number, worldY: number, height: number, owner = 'strike') {
  const { id, name, size, shield } = base;
  if (!shield) return;
  const { r: radius, h: heightZ } = shield, locked = shield.locked || ('generator' in base && base.generator.screened);
  const spent = !locked && wearHull(world, shield, amount);
  if (!locked) {
    const site = 'generator' in base ? base.parent : base;
    site.alarm = true;
    if (owner === 'player' || owner === 'strike') {
      shield.foughtAt = world.time;
      if ('generator' in base) base.generator.foughtAt = world.time;
    }
  }
  world.events.emit('shieldWear', { id, x: worldX, y: worldY, z: height, owner, amount, left: domeLeft(shield), locked });
  if (!spent) return;
  dropShield(world, base);
  world.events.emit('shieldDown', { id, name, size, x: shield.x, y: shield.y, r: radius, h: heightZ });
}

/** What fed it, at {x, y}, dies: `share` of its full strength goes at once, whether anything wears it or not, and for good. */
export function takeShare(world: World, base: Shielded, share: number, { x: worldX, y: worldY }: Point) {
  const { shield } = base;
  if (!shield) return;
  shield.most = Math.max(0, shield.most - shield.maxHp * share);
  wearShield(world, base, shield.maxHp * share, ...sideAt(shield, worldX, worldY, SHIELD.fed), 'env');
}

/** Wear every shield that one of the circles at `places` [[x, y]] touches, once: where that lies on it, or at the nearest point of its foot. */
export function wearShields(world: World, places: Pair[], radius: number, amount: number, owner?: Owner, airburstZ?: number) {
  for (const base of world.shielded) {
    const { shield } = base;
    if (!shield || (airburstZ !== undefined && airburstZ > shield.ground + shield.h + radius)) continue;
    const reach = airburstZ === undefined ? shield.r : reachAt(shield, airburstZ - radius);
    const on = places.find(([worldX, worldY]) => Math.hypot(worldX - shield.x, worldY - shield.y) < reach + radius);
    if (on) wearShield(world, base, amount, ...pointOn(shield, ...on), owner);
  }
}

/** The point `gap` off the shield that (x, y) lies in or too near to, straight out from its middle: [x, y]. */
export function clearOfShields(world: World, worldX: number, worldY: number, gap = SHIELD.clear): Pair {
  for (const { shield } of world.shielded) if (shield && Math.hypot(worldX - shield.x, worldY - shield.y) < shield.r + gap) return beside(shield, worldX, worldY, shield.r + gap);
  return [worldX, worldY];
}

/** Nobody of the player's side gets into a shield: push body b (radius r, its feet at the absolute height z) back out. Returns the base it ran into. */
export function heldAtShield(world: World, end: Point, radius: number, height = -Infinity) {
  for (const base of world.shielded) {
    const { shield } = base;
    if (!shield) continue;
    const rim = reachAt(shield, height), deep = rim && rim + radius - Math.hypot(end.x - shield.x, end.y - shield.y);
    if (deep <= 0) continue;
    pushOut(shield, end, Math.min(deep, SHIELD.push));
    return base;
  }
}

/** The player runs into one: a spark now and then. */
export function leanOnShield(world: World, player: Player, height: number, dt: number) {
  for (const { shield } of world.shielded) if (shield) shield.touchT -= dt;
  const base = heldAtShield(world, player, player.radius, height), shield = base?.shield;
  if (!shield || shield.touchT > 0) return;
  shield.touchT = SHIELD.touch;
  const [worldX, worldY] = beside(shield, player.x, player.y, reachAt(shield, height));
  if (base.size === 'gate') world.events.emit('barrierTouch', { x: worldX, y: worldY });
  world.events.emit('shieldTouch', { id: base.id, x: worldX, y: worldY, z: height + player.radius });
}

/**
 * Something to shoot at for guns that find no machine they can hurt: the nearest point of a shield within `range` of (x, y), in the shape of an
 * enemy. Only of a base that is awake, or guns would start its fight, and of none that its furnaces feed (`asleep`, `lit`: of these too). open(x, y): can it be hit there? Undefined: none.
 */
export function shieldMark(
  world: World, worldX: number, worldY: number, range: number,
  { asleep = false, lit = false, open = () => true }: { asleep?: boolean; lit?: boolean; open?: Inside } = {}
): ShieldMark | undefined {
  for (const base of world.shielded) {
    const { id, shield, state } = base;
    if (!shield || shield.locked || ('generator' in base && base.generator.screened) || !(asleep || state === 'active') || (isFed(base) && !lit)) continue;
    const { x: x0, y: y0 } = shield, distance = Math.hypot(worldX - x0, worldY - y0), factor = distance > 0 ? Math.min(1, (shield.r - 1) / distance) : 1;
    const at = { x: x0 + (worldX - x0) * factor, y: y0 + (worldY - y0) * factor };
    if (distance - shield.r > range || !open(at.x, at.y)) continue;
    return { id, type: 'mite', ...at, z: 0, vx: 0, vy: 0, hp: shield.hp, bare: 0,
      get dead() { return base.shield !== shield; } };
  }
}

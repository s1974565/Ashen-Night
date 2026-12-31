import type { Enemy, SiegeGun, SiegeMark, Sentry, World, Shell } from './types.ts';
export type { SiegeGun } from './types.ts';
import type { Point } from '../core/math.ts';
// The great guns of a fortress (a turret of kind 'siege', DEFENCE.turrets.siege): they lob shells by themselves over their front (`arc`), and what gets beside or behind them is safe from them. The
// nearest of the giants goes before everything, from as far off as they reach; of all others they rather take what is large and what is far off, the thickest of the tide (tide.ts) above all, and leave to the small guns what is
// near. Never at anything near the player's side, nor so near that their own blast would reach them. A shell strikes the machine it lands on, now and then on its weak point (ALLY_AI.weakAim), and bursts
// around it. For a few small ones nobody mans them: they are silent until the first giant is within their reach or, on the first night, until they are ordered to (director/rampart.ts; world.gunsAwake, event gunsWake {x, y}), then all of them swing and open fire.
import { ALLY_AI, ENEMIES, ENEMY_AI, EXPLOSION } from '../config/index.ts';
import { fading } from '../core/battle/falloff.ts';
import { angleDiff, clamp, dist2, lerp, norm, smoothstep } from '../core/math.ts';
import { damageEnemy, explode, heavyOne, hitFactor, hitScute, markOn, meetAt, scuteToward, spotFrom, thickest, weakBlast } from './combat.ts';
import { covers, footOf } from './front.ts';
import { fallsOn } from './hull.ts';
import { boostOf, loadOf } from './overcharge.ts';
import { feetAt, heightAt } from './terrain.ts';

const LOOKS = 12; // at how many of the crowd it looks
const fade = fading(EXPLOSION.fall);
const INTO = 0.6; // a shell strikes a large body so far before its middle, share of its radius
const SLOWED = 0.25; // share of its speed it keeps for that moment (ENEMY_AI.slowRecover)

/** May a shell of s fall on (x, y), `high` over the ground there, within its reach and `clear` of the player's side? Its barrels are not lowered to what is right under it. */
function fits(world: World, gun: SiegeGun, x: number, y: number, clear: number, high = 0) {
  const { reach: [least, most] } = gun.def, d2 = dist2(gun.x, gun.y, x, y), player = world.player;
  const drop = footOf(world, gun) + gun.def.muzzle.up - heightAt(world.map, x, y) - high;
  return d2 > least * least && d2 < most * most && drop < -Math.tan(gun.def.pitch[0]) * Math.sqrt(d2) && covers(gun, x, y) && dist2(x, y, player.x, player.y) > clear * clear && !world.allies.some((ally) => !ally.dead && dist2(x, y, ally.x, ally.y) < clear * clear);
}

/** What it can be laid on: {e (of the field) or x, y (of the tide), vx, vy, high (over the ground, where a shell is to strike it), r (so far before its middle), clear (as fits() has it)}. */
type MarkOrigin = ({ e: Enemy } | Point) & Partial<Pick<SiegeMark, 'vx' | 'vy' | 'high' | 'r'>>;
const markOf = (at: MarkOrigin, clear: number): SiegeMark => ({ e: null, vx: 0, vy: 0, high: 0, r: 0, clear, ...at });

/** The nearest of the giants on the field that may be fired at, by the edge of its body, or null. */
function nearestGiant(world: World, gun: SiegeGun) {
  const { clear: [, clear] } = gun.def;
  let best = null, least = Infinity;
  for (const enemy of world.bigEnemies) {
    const { boss, static: dugIn, radius } = ENEMIES[enemy.type];
    if (enemy.dead || dugIn || !boss) continue;
    const distance = Math.hypot(enemy.x - gun.x, enemy.y - gun.y) - radius;
    if (distance >= least || !fits(world, gun, enemy.x, enemy.y, clear, markOn(enemy, 'body').up)) continue;
    best = enemy;
    least = distance;
  }
  if (!best || best === gun.mark?.e) return best && gun.mark;
  const weak = world.rng.chance(ALLY_AI.weakAim);
  return markOf({ e: best, high: markOn(best, spotFrom(best, gun.x, gun.y, weak), gun.x, gun.y).up, r: ENEMIES[best.type].radius * INTO }, clear);
}

/** What a mark of this size (units) at (x, y) is worth to it: the farther off the more (`favours`). */
function worth({ x: sx, y: sy, def: { favours: { far, near } } }: SiegeGun, size: number, x: number, y: number) {
  return size * lerp(near, 1, smoothstep(...far, Math.hypot(x - sx, y - sy)));
}

/** How many stand within r of e. */
function crowdAt(world: World, { x, y }: Point, radius: number) {
  let count = 0;
  world.forEnemiesNear(x, y, radius, (nearby) => { if (!nearby.dead && dist2(nearby.x, nearby.y, x, y) < radius * radius) count++; });
  return count;
}

/** A giant, or else what is worth the most to it: a large machine on the field or still on its way in, the thickest of the tide, or one of the crowd; null where there is nobody. */
function pickMark(world: World, gun: SiegeGun): SiegeMark | null {
  const { rng, enemies } = world, { heavy, splash, favours, clear: [clear, near] } = gun.def, may = (x: number, y: number) => fits(world, gun, x, y, clear);
  const giant = nearestGiant(world, gun);
  if (giant) return giant;
  const crowdWorth = (count: number) => favours.crowd * Math.sqrt(count);
  let best = null, top = 0;
  const offer = (size: number, { x, y }: Point, isOpen: () => boolean, make: () => SiegeMark) => {
    const value = worth(gun, size, x, y);
    if (value <= top || !isOpen()) return;
    top = value;
    best = make();
  };
  for (const enemy of enemies) {
    const { mass, static: dugIn, radius } = ENEMIES[enemy.type];
    if (enemy.dead || dugIn || mass < heavy) continue;
    offer(radius, enemy, () => fits(world, gun, enemy.x, enemy.y, near, markOn(enemy, 'body').up), () => markOf({ e: enemy, high: markOn(enemy, 'body').up, r: radius * INTO }, near));
  }
  const one = heavyOne(world, heavy, may), thick = thickest(world, splash, may);
  if (one) offer(ENEMIES[one.type].radius, one, () => true, () => markOf({ x: one.x, y: one.y, vx: one.ux * one.speed, vy: one.uy * one.speed }, clear));
  if (thick) offer(crowdWorth(thick.n), thick, () => true, () => markOf({ x: thick.x, y: thick.y }, clear));
  for (let index = 0; index < LOOKS && enemies.length; index++) {
    const enemy = rng.pick(enemies);
    if (!enemy.dead) offer(crowdWorth(crowdAt(world, enemy, splash)), enemy, () => may(enemy.x, enemy.y), () => markOf({ e: enemy }, clear));
  }
  return best;
}

/** Can it still be fired at? */
function holds(world: World, gun: SiegeGun, { e: enemy, x, y, high, clear }: SiegeMark) {
  return enemy ? !enemy.dead && fits(world, gun, enemy.x, enemy.y, clear, high) : fits(world, gun, x, y, clear);
}

/** Where a shell that is fired now meets it: {x, y, high}. What is on the field is followed step by step, what is still on its way in goes on as it was seen. */
function meets(gun: SiegeGun, mark: SiegeMark, dt: number) {
  if (!mark.e) {
    mark.x += mark.vx * dt;
    mark.y += mark.vy * dt;
  }
  const { x, y, vx, vy } = mark.e ?? mark, flight = Math.hypot(x - gun.x, y - gun.y) / gun.def.speed, mx = x + vx * flight, my = y + vy * flight, distance = Math.hypot(mx - gun.x, my - gun.y) || 1;
  return { x: mx - ((mx - gun.x) / distance) * mark.r, y: my - ((my - gun.y) / distance) * mark.r, high: mark.high };
}

/** How the barrel that fires next has to point {aim, pitch} for the flight of its shell to begin along it: it stands `beside` the middle of the gun, and the shell falls by `gravity` on its way. */
function laying(world: World, gun: SiegeGun, { x, y, high }: Point & { high: number }) {
  const { muzzle: { up, ahead, beside }, speed, gravity, pitch: [low, top] } = gun.def, distance = Math.hypot(x - gun.x, y - gun.y), flight = distance / speed;
  const drop = heightAt(world.map, x, y) + high - footOf(world, gun) - up;
  let pitch = 0;
  for (let index = 0; index < 4; index++) { // the muzzle is nearer to the mark the lower the barrel points
    const way = Math.max(1, distance - ahead * Math.cos(pitch));
    pitch = Math.atan((drop - ahead * Math.sin(pitch) + (gravity * flight * flight) / 2) / way);
  }
  return { aim: Math.atan2(y - gun.y, x - gun.x) - Math.asin(clamp((-gun.side * beside) / distance, -1, 1)), pitch: clamp(pitch, low, top) };
}

/** Does the first giant come within their reach? */
function wake(world: World, { x, y, def: { reach: [, most] } }: SiegeGun) {
  const one = world.bigEnemies.find((enemy) => !enemy.dead && ENEMIES[enemy.type].boss && !ENEMIES[enemy.type].static && dist2(x, y, enemy.x, enemy.y) < most * most);
  if (one) wakeGreat(world, one);
}

/** They are manned: from now on all of them swing and fire. (x, y): at what they were called for. */
export function wakeGreat(world: World, { x, y }: Point) {
  if (world.gunsAwake) return;
  world.gunsAwake = true;
  for (const gun of world.sentries) if (gun.kind === 'siege') gun.look = 0;
  world.events.emit('gunsWake', { x, y });
}

/** The largest machine whose body (x, y) lies in, or null. */
function under(world: World, x: number, y: number): Enemy | null {
  let found: Enemy | null = null;
  world.forEnemiesNear(x, y, ENEMY_AI.bigRadius, (enemy) => {
    const { radius } = ENEMIES[enemy.type];
    if (!enemy.dead && dist2(enemy.x, enemy.y, x, y) < radius * radius && radius > (found ? ENEMIES[found.type].radius : 0)) found = enemy;
  });
  return found;
}

/** A giant feels it: it checks its step, whatever it is about goes on. Event: siegeHit {id, x, y, lift, weak (on the weak point)}. */
function jar(world: World, enemy: Enemy, at: Point & { lift: number; weak: boolean }) {
  enemy.slow = Math.min(enemy.slow, SLOWED);
  world.events.emit('siegeHit', { id: enemy.id, enemy: enemy.type, ...at });
}

/** Trace the terminal tangent after spread and movement, against the target's current pose. */
function struckPart(world: World, gun: SiegeGun, enemy: Enemy, x: number, y: number, z: number) {
  const distance = Math.hypot(x - gun.x, y - gun.y) || 1;
  const slope = (z - footOf(world, gun) - gun.def.muzzle.up) / distance - gun.def.gravity * distance / (2 * gun.def.speed ** 2);
  const foot = feetAt(world.map, enemy.x, enemy.y, ENEMIES[enemy.type].height) + enemy.z;
  const hit = meetAt(enemy, enemy.x - gun.x, enemy.y - gun.y, (x - gun.x) / distance, (y - gun.y) / distance, z - foot - slope * distance, slope, 0, distance);
  return hit.at <= distance && hit.scute < 0 ? hit.part : 'shell';
}

function burst(world: World, gun: SiegeGun, { x, y, high, boost }: Shell) {
  const { splash, damage, ap, blast, apBlast, knock } = gun.def, enemy = under(world, x, y), lift = high || fallsOn(world, x, y);
  const plate = enemy?.scutes ? scuteToward(enemy, x - enemy.x, y - enemy.y) : -1;
  if (enemy && plate >= 0) hitScute(world, enemy, plate, ap, damage * boost, true);
  else if (enemy) {
    const [nx, ny] = norm(enemy.x - gun.x, enemy.y - gun.y);
    const z = heightAt(world.map, x, y) + lift;
    const part = struckPart(world, gun, enemy, x, y, z);
    const impact = damage * hitFactor(enemy, ap, part, false).share;
    const nearby = part === 'weak' ? 0 : weakBlast(world, enemy, {
      x, y, z, radius: splash, damage: blast, ap: apBlast, fade
    });
    const amount = Math.max(impact, nearby);
    if (amount) damageEnemy(world, enemy, amount * boost, nx, ny, knock, 'sentry', false, gun);
    if (ENEMIES[enemy.type].boss) jar(world, enemy, { x, y, lift, weak: amount > 0 && (part === 'weak' || nearby > impact) });
  }
  explode(world, x, y, splash, blast * boost, { ap: apBlast, knock, friendly: true, noSelf: true, source: 'siege', owner: 'sentry', from: gun, struck: enemy, lift });
}

/** How far the barrel on this `side` (-1 left, 1 right) is with its loading, 0 as it fires .. 1 as it fires again: it has the time of two shots for that, for they take turns. */
export function loadingOf(gun: Sentry, side: number) {
  const progress = gun.load ? 1 - gun.cd / gun.load : 1;
  return gun.side === side ? progress / 2 : (1 + progress) / 2;
}

/** Shells in flight complete their arcs even if the gun is lost. */
function landShells(world: World, gun: SiegeGun, dt: number) {
  if (!gun.shells?.length) return;
  gun.shells = gun.shells.filter((shell) => {
    shell.t -= dt;
    if (shell.t > 0) return true;
    burst(world, gun, shell);
    return false;
  });
}

function fire(world: World, gun: SiegeGun, { x, y, high }: Point & { high: number }) {
  const { def } = gun, distance = Math.hypot(x - gun.x, y - gun.y), delay = distance / def.speed, off = def.spread * distance, tx = x + world.rng.range(-off, off), ty = y + world.rng.range(-off, off);
  (gun.shells ??= []).push({ x: tx, y: ty, high, t: delay, boost: boostOf(gun) });
  gun.side = -gun.side;
  world.events.emit(
    'sentryShot',
    { side: gun.side, id: gun.id, x: gun.x, y: gun.y, up: gun.up, aim: gun.aim, pitch: gun.pitch, kind: 'siege', spin: 0, town: gun.town, tx, ty, high, delay }
  );
}

/** Which mark it is laid on: one as soon as the smoke has cleared (`rest`), looked over again `last` s before the shot, for the crowd has moved on by then, and at once when that is gone. s.laid: for how long. */
function choose(world: World, gun: SiegeGun, dt: number) {
  const { def: { rest, last } } = gun, gone = gun.mark && !holds(world, gun, gun.mark);
  gun.look -= dt;
  gun.laid += dt;
  if (gun.look > 0 && !gone) return;
  const mark = pickMark(world, gun);
  if (mark !== gun.mark) gun.laid = 0;
  gun.mark = mark;
  gun.look = !mark ? rest : gun.cd > last ? gun.cd - last : 2 * last;
}

/**
 * It is laid on its next mark while it loads, follows it, and fires once it has borne on it for `lay` s. s.cd: s to its next shot, s.load: s it was when it last fired; s.side: the barrel that fired last; s.mark: what it is laid on (markOf), null right after a shot;
 * its aim and pitch stay as they were then.
 */
export function updateSiegeGun(world: World, gun: SiegeGun, dt: number) {
  const { def } = gun;
  landShells(world, gun, dt);
  gun.firing = false;
  gun.cd = Math.max(0, gun.cd - dt * loadOf(gun));
  if (!world.gunsAwake) {
    gun.look -= dt;
    if (gun.look > 0 || world.rampart) return; // on the first night they wait for the order
    gun.look = 1;
    return wake(world, gun);
  }
  choose(world, gun, dt);
  if (!gun.mark) return;
  const at = meets(gun, gun.mark, dt), to = laying(world, gun, at), swing = angleDiff(gun.aim, to.aim), lift = to.pitch - gun.pitch, most = def.turn * dt;
  gun.aim += clamp(swing, -most, most);
  gun.pitch += clamp(lift, -most, most);
  if (Math.abs(swing) > most || Math.abs(lift) > most) gun.laid = 0;
  if (gun.cd > 0 || gun.laid < def.lay) return;
  gun.firing = true;
  gun.cd = gun.load = (gun.hp < gun.maxHp * def.worn.below ? def.worn.every : def.every) * world.rng.range(0.85, 1.15);
  fire(world, gun, at);
  gun.mark = null;
  gun.look = def.rest;
}

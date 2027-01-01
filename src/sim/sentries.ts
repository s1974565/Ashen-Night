import type { AutoSentry, Enemy, GunTarget, SentryDef, SentryOptions, Sentry, World } from './types.ts';
// Turrets, called from orbit or set up by the town: gatlings whose barrels spin up before they pour out rounds, rocket launchers and light guns.
// Per turret, for render/ui/audio: up (height of what it stands on), stand (that is a stand on open ground, up to whose legs one can walk, not a wall), aim, spin (0..1 of full speed), firing, kills. Events: sentryShot {id, x, y, up, aim, kind, spin, town} per
// round, sentryEnd {id, x, y, up (undefined on a carrier's roof), aim, name, kind, kills, town (nobody called it), place (the settlement it guards), cause}. It stands until its rounds
// are spent or the swarm has broken it; cause: 'spent' | 'lost' | 'own' (the player's own strike) | 'replaced' (a newer one took its place) | 'left' (given up with its line)
// | 'felled' (what it stood on went down). A refillable gun stays dark and silent until a supply station replenishes it.
// A fortress gun has plates, a limited firing arc and a `post` (director/mounts.ts).
import { ALLY_AI, ENEMIES, STRIKE_RULES } from '../config/index.ts';
import { angleDiff, clamp, dist2, lerp } from '../core/math.ts';
import { breakable, canHurt, damageSentry, endSentry, getsThrough, markOn, platesFor, spawnBullet, spotFrom } from './combat.ts';
import { covers, footOf } from './front.ts';
import { boostOf, paceOf } from './overcharge.ts';
import { shieldMark } from './shields.ts';
import { updateSiegeGun } from './siegeguns.ts';
import { feetAt, heightAt, lineOfSight, shotBlocked, wallBetween, wallsAround } from './terrain.ts';

export { breakable, damageSentry, endSentry, footOf };

const SENTRY = STRIKE_RULES.sentry;
type Barrel = typeof SENTRY.gun | typeof SENTRY.light | typeof SENTRY.turret | typeof SENTRY.rocket;
type BarrelStats = Barrel & { tilt?: [number, number]; bulletSpeed?: number; turnRate?: number; beside?: number };
const barrels: Record<AutoSentry['kind'], BarrelStats> = SENTRY;

/** Set up a turret of a strike's or the town's kind at (x, y), `up` over the ground there. Without `ammo` in its def it never runs dry, without `hp` nothing harms it. brow: it stands before the edge of a wall, up on it; post: which gun of a fortress it is; patched: put together again after an earlier night; given: the ship sent it by itself, so it takes no place among those called. */
export function addSentry(
  world: World, def: SentryDef, x: number, y: number,
  { aim = 0, up = 0, stand = false, town = false, place = null, post = null, patched = false, brow = false, given = false }: SentryOptions = {}
): Sentry {
  const { ammo = Infinity, hp = Infinity, radius = SENTRY.radius } = def, id = world.nextId++;
  const sentry = { id, x, y, up, stand, def, kind: def.gun, radius, ammo, maxAmmo: ammo, ...platesFor(def, hp), town, place, post, patched, given, aim, front: aim, spin: 0, firing: false, kills: 0,
    target: null, weakAim: false, cd: 0, empty: false, overcharge: 0, look: town ? world.rng.next() * SENTRY.idle : 0, dead: false, end: null } as Sentry;
  if (sentry.kind === 'siege' || sentry.kind === 'turret') sentry.side = -1; // the barrel that fired last, of two
  if (sentry.kind === 'siege') Object.assign(sentry, { pitch: 0, laid: 0, mark: null });
  sentry.brow = brow;
  sentry.walls = wallsAround(world.map, x, y, def.range ?? 0, brow ? footOf(world, sentry) : null);
  world.sentries.push(sentry);
  return sentry;
}

/** A turret the player called; one too many sends the oldest away. */
export function callSentry(world: World, def: SentryDef, x: number, y: number, aim?: number) {
  const called = world.sentries.filter((sentry) => !sentry.town && !sentry.given && !sentry.dead);
  if (called.length >= SENTRY.maxCalled) endSentry(called[0], 'replaced');
  return addSentry(world, { ...def, refills: true }, x, y, { aim });
}

/** Can one walk right up to it? Not where it stands up on a wall. */
export const onFoot = (sentry: Sentry) => !sentry.up || sentry.stand;

export const hasRounds = (sentry: Sentry) => !sentry.empty && sentry.ammo >= 1;

/** Can the swarm get at it from the ground at (x, y)? Not at one on a wall from the foot of it. */
export const reachable = (world: World, sentry: Sentry, x: number, y: number) => breakable(sentry) && footOf(world, sentry) - heightAt(world.map, x, y) < SENTRY.climb;

/**
 * Weak-point aim never qualifies a target. Recheck a gatling's firing angle as a plate turns towards it.
 */
function canEngage(sentry: AutoSentry, enemy: Enemy) {
  if (sentry.kind === 'gun' && ENEMIES[enemy.type].strides) return false;
  const { ap } = sentry.def;
  return sentry.kind === 'rocket' ? canHurt(ap, enemy, true) : getsThrough(ap, enemy, sentry.x, sentry.y, 'body');
}

/**
 * Weight distance by barrel travel and preferred armour so the turret sweeps a crowd in order.
 */
function pickTarget(world: World, sentry: AutoSentry) {
  const ux = Math.cos(sentry.aim), uy = Math.sin(sentry.aim);
  const { prefers = 0 } = sentry.def, foot = footOf(world, sentry);
  const sees = (enemy: Enemy) => (sentry.def.fall || lineOfSight(
    world.map, sentry.x, sentry.y, enemy.x, enemy.y,
    SENTRY.over + Math.max(0, foot - heightAt(world.map, enemy.x, enemy.y)) / 2
  )) && clearTo(world, sentry, enemy);
  const found: [number, Enemy][] = []; // [how far it counts as, whom], within the rings looked at and not found hidden yet
  let heap: Enemy | null = null;
  const add = (from2: number, to2: number) => (enemy: Enemy) => {
    const d2 = dist2(enemy.x, enemy.y, sentry.x, sentry.y);
    if (enemy.dead || d2 > to2 || d2 <= from2 || !covers(sentry, enemy.x, enemy.y) || !canEngage(sentry, enemy)) return;
    if (sentry.mount && sentry.kind === 'gun' && enemy.type === 'heap') {
      if (!heap || d2 < dist2(heap.x, heap.y, sentry.x, sentry.y)) heap = enemy;
      return;
    }
    const { armor, static: dugIn } = ENEMIES[enemy.type];
    if (sentry.town ? dugIn || enemy.post?.spared : enemy.post) return;
    const distance = Math.sqrt(d2) + 1e-6;
    found.push([distance * (armor < prefers ? SENTRY.beneath : 1) * (1 + SENTRY.swing * (1 - ((enemy.x - sentry.x) * ux + (enemy.y - sentry.y) * uy) / distance)), enemy]);
  };
  const [first, wider] = SENTRY.rings, { range } = sentry.def;
  for (let from = 0, to = Math.min(first, range); ; from = to, to = Math.min(to * wider, range)) {
    world.forEnemiesNear(sentry.x, sentry.y, to, add(from ? from * from : -1, to * to));
    found.sort((left, right) => right[0] - left[0]);
    while (found.length && (to === range || found[found.length - 1][0] <= to)) { // nobody farther out counts as nearer than that
      const [, enemy] = found.pop()!;
      if (sees(enemy)) return enemy;
    }
    if (to === range) return heap && sees(heap) ? heap : null;
  }
}

/** Check the body when choosing a target. A gatling may aim higher once it has a lock. */
function aimsAt(sentry: AutoSentry, target: GunTarget) {
  const { x, y } = sentry;
  const spot = sentry.kind === 'gun'
    ? spotFrom(target, x, y, sentry.target === target && sentry.weakAim)
    : sentry.def.plain ? 'body' : 'soft';
  return markOn(target, spot, x, y);
}

/** How far over its barrels the mark on a target is, for one that is `dist` away, and how they have to be tilted for it. */
const riseTo = (world: World, sentry: AutoSentry, target: GunTarget) => feetAt(world.map, target.x, target.y, ENEMIES[target.type].height) + aimsAt(sentry, target).up - footOf(world, sentry) - muzzleOf(sentry);
const slopeTo = (world: World, sentry: AutoSentry, target: GunTarget, dist: number) => Math.atan2(riseTo(world, sentry, target), Math.max(dist - aimsAt(sentry, target).rim, 1));
const tiltTo = (world: World, sentry: AutoSentry, target: GunTarget, dist: number) => clamp(
  slopeTo(world, sentry, target, dist) + ((sentry.def.fall ?? 0) * dist) / (2 * speedOf(sentry) ** 2),
  ...(barrels[sentry.kind].tilt ?? SENTRY.tilt)
);

/** How fast its rounds fly; a gun that reaches far has a `speed` and a `spread` of its own, and lobs them: `fall`. */
const speedOf = ({ def, kind }: AutoSentry) => def.rocketSpeed ?? def.speed ?? barrels[kind].bulletSpeed!;

/** Is the way of a lobbed round to t free, over the ground and everything that stops rounds? */
function clearArc(world: World, sentry: AutoSentry, target: GunTarget) {
  const { map } = world, dx = target.x - sentry.x, dy = target.y - sentry.y, dist = Math.hypot(dx, dy), z0 = footOf(world, sentry) + muzzleOf(sentry), z1 = z0 + riseTo(world, sentry, target), steps = Math.ceil(dist / SENTRY.arcStep);
  const rise = (sentry.def.fall! * (dist / speedOf(sentry)) ** 2) / 2;
  for (let index = 1; index < steps; index++) {
    const progress = index / steps, x = sentry.x + dx * progress, y = sentry.y + dy * progress, up = lerp(z0, z1, progress) + rise * progress * (1 - progress) - heightAt(map, x, y);
    if (up < 0 || shotBlocked(map, x, y, up)) return false;
  }
  return true;
}

/** Is no wall in the way of its rounds? One up on a wall leaves alone what it would have to look down on more steeply than its barrels go. */
function clearTo(world: World, sentry: AutoSentry, target: GunTarget) {
  if (sentry.mount) return true;
  if (sentry.def.fall) return clearArc(world, sentry, target);
  const z = footOf(world, sentry) + muzzleOf(sentry), steep = sentry.brow && slopeTo(
    world, sentry, target, Math.hypot(target.x - sentry.x, target.y - sentry.y)
  ) < (barrels[sentry.kind].tilt ?? SENTRY.tilt)[0];
  return !steep && !wallBetween(sentry.walls, sentry.x, sentry.y, z, target.x, target.y, z + riseTo(world, sentry, target));
}

/** Keep a living target; look for a better one now and then, and for the next one at once. */
function updateTarget(world: World, sentry: AutoSentry, dt: number) {
  sentry.look -= dt;
  const current = sentry.target;
  if (current && (current.dead || (sentry.kind === 'gun' && 'facing' in current && !canEngage(sentry, current)))) {
    sentry.target = null;
    sentry.look = 0;
  }
  if (sentry.look > 0) return;
  const target = pickTarget(world, sentry) ?? shieldMark(world, sentry.x, sentry.y, sentry.def.range);
  if (target !== sentry.target) {
    sentry.weakAim = sentry.kind === 'gun' && !!target && 'facing' in target && !!ENEMIES[target.type].weak
      && world.rng.chance(ALLY_AI.weakAim);
    sentry.target = target;
  }
  if (target && !clearTo(world, sentry, target)) sentry.target = null;
  sentry.look = sentry.target ? SENTRY.retarget : sentry.town ? SENTRY.idle : SENTRY.look;
}

const muzzleOf = ({ kind }: AutoSentry) => barrels[kind].height;

/** Swing toward where the target will be; returns how far off the barrels still are (rad) and its distance. */
function aimAt(world: World, sentry: AutoSentry, target: GunTarget, dt: number) {
  const speed = speedOf(sentry), mark = aimsAt(sentry, target);
  const flight = Math.hypot(target.x - sentry.x, target.y - sentry.y) / speed;
  const x = target.x + mark.x + target.vx * flight, y = target.y + mark.y + target.vy * flight;
  const off = angleDiff(sentry.aim, Math.atan2(y - sentry.y, x - sentry.x)), rate = barrels[sentry.kind].turnRate ?? SENTRY.turnRate, turn = clamp(off, -rate * dt, rate * dt);
  sentry.aim += turn;
  const dist = Math.hypot(x - sentry.x, y - sentry.y);
  sentry.pitch = tiltTo(world, sentry, target, dist);
  return [Math.abs(off - turn), dist, sentry.pitch];
}

function fire(world: World, sentry: AutoSentry, target: GunTarget, pitch: number, dist: number) {
  const { def, kind } = sentry, { fall = 0 } = def, settings = barrels[kind], speed = speedOf(sentry), body = ENEMIES[target.type].radius, { up, rim } = aimsAt(sentry, target);
  const gap = dist - body - 1, reach = settings.ahead * Math.cos(pitch), ahead = clamp(gap, 0, reach), close = gap < reach; // up against the barrels: the round starts beside it, at the height it aims for
  const angle = sentry.aim + (world.rng.next() - 0.5) * (def.spread ?? settings.spread), cx = Math.cos(angle), cy = Math.sin(angle);
  if (sentry.side) sentry.side = -sentry.side;
  const beside = (sentry.side ?? 0) * (settings.beside ?? 0), x = sentry.x + cx * ahead - cy * beside, y = sentry.y + cy * ahead + cx * beside, distance = Math.max(dist - ahead, 1);
  const tz = feetAt(world.map, target.x, target.y, ENEMIES[target.type].height) + up, z = close ? tz : footOf(world, sentry) + muzzleOf(sentry) + Math.tan(pitch) * ahead;
  const rise = kind === 'rocket' ? distance : Math.max(distance - rim, 1); // a round is at that height where it meets the body
  const shot = { x, y, z, vx: cx * speed, vy: cy * speed, vz: ((tz - z) * speed) / rise + (fall * rise) / (2 * speed), fall, damage: def.damage * boostOf(sentry), knock: settings.knock, radius: settings.radius,
    owner: 'sentry' as const, from: sentry, pierce: def.pierce, ap: def.ap, life: def.range / speed };
  if (kind === 'rocket') Object.assign(shot, { rocket: true, splash: def.splash, source: def.source, life: distance / speed, tx: x + cx * distance, ty: y + cy * distance });
  spawnBullet(world, shot);
  sentry.ammo--;
  world.events.emit('sentryShot', { id: sentry.id, x: sentry.x, y: sentry.y, up: sentry.up, aim: angle, pitch, kind, side: sentry.side, spin: sentry.spin, town: sentry.town });
}

/** So much of all its rounds more for a gun that can be filled again. */
export function refill(sentry: Sentry, share: number) {
  if (sentry.def.refills) sentry.ammo = Math.min(sentry.maxAmmo, sentry.ammo + sentry.maxAmmo * share);
}

/** Has it nothing left to fire? Once empty it waits until there is a little more than the first round. */
function runsDry(world: World, sentry: Sentry) {
  if (!sentry.def.refills) return sentry.empty;
  const dry = sentry.empty ? sentry.ammo < sentry.maxAmmo * SENTRY.resumeAmmo : sentry.ammo < 1;
  if (dry === sentry.empty) return sentry.empty;
  sentry.empty = dry;
  world.events.emit(dry ? 'gunEmpty' : 'gunRefilled', { id: sentry.id, x: sentry.x, y: sentry.y, up: sentry.up });
  if (dry) Object.assign(sentry, { target: null, spin: 0, firing: false });
  return dry;
}

function updateSentry(world: World, sentry: AutoSentry, dt: number) {
  if (runsDry(world, sentry)) return;
  if (sentry.mount) {
    ({ x: sentry.x, y: sentry.y } = sentry.mount);
    if (sentry.mount.s < 0) return;
  }
  updateTarget(world, sentry, dt);
  sentry.spin = clamp(sentry.spin + (sentry.target ? dt / SENTRY.spinUp : -dt / SENTRY.spinDown), 0, 1);
  sentry.cd = Math.max(sentry.cd - dt, -dt); // the part of a step a round came late counts toward the next one
  sentry.firing = false;
  if (!sentry.target) return;
  const [off, dist, pitch] = aimAt(world, sentry, sentry.target, dt), pace = sentry.kind === 'gun' ? sentry.spin : 1;
  sentry.firing = off < SENTRY.aimTol && pace >= SENTRY.fireAt;
  if (!sentry.firing || sentry.cd > 0) return;
  if (!clearTo(world, sentry, sentry.target)) { sentry.look = 0; sentry.firing = false; return; } // it has run behind something
  sentry.cd += 1 / (sentry.def.rate * pace * paceOf(sentry));
  fire(world, sentry, sentry.target, pitch, dist);
  if (sentry.ammo < 1) runsDry(world, sentry);
}

export function updateSentries(world: World, dt: number) {
  const keep = [];
  for (const sentry of world.sentries) {
    if (sentry.ammo <= 0 && !sentry.def.refills) endSentry(sentry, 'spent');
    if (sentry.dead) {
      world.events.emit(
        'sentryEnd',
        { id: sentry.id, x: sentry.x, y: sentry.y, up: sentry.mount ? undefined : sentry.up, aim: sentry.aim, name: sentry.def.name!, kind: sentry.kind, kills: sentry.kills, town: sentry.town, place: sentry.place, cause: sentry.end }
      );
      continue;
    }
    if (sentry.kind === 'siege') updateSiegeGun(world, sentry, dt);
    else updateSentry(world, sentry, dt);
    keep.push(sentry);
  }
  world.sentries = keep;
}

// Turrets, called from orbit or set up by the town: gatlings whose barrels spin up before they pour out rounds, rocket launchers and light guns.
// Per turret, for render/ui/audio: up (height of what it stands on), stand (that is a stand on open ground, up to whose legs one can walk, not a wall), aim, spin (0..1 of full speed), firing, kills. Events: sentryShot {id, x, y, up, aim, kind, spin, town} per
// round, sentryEnd {id, x, y, up (undefined on a carrier's roof), aim, name, kind, kills, town (nobody called it), place (the settlement it guards), cause}. It stands until its rounds
// are spent or the swarm has broken it; cause: 'spent' | 'lost' | 'own' (the player's own strike) | 'replaced' (a newer one took its place) | 'left' (given up with its line)
// | 'felled' (what it stood on went down). One whose def `refills` stays when its rounds are spent, dark and silent (`empty`), until a supply station has given it some (refill); events gunEmpty and gunRefilled {x, y, up}. A gun of a fortress is hit on its plates first (combat/plates.js), covers only `arc` to either side of its front, and says which `post` it is (director/mounts.js).
import { ENEMIES, POSITIONS, STRIKE_RULES } from '../config/index.js';
import { angleDiff, clamp, dist2, lerp } from '../core/math.js';
import { breakable, canHurt, damageSentry, endSentry, getsThrough, markOn, platesFor, spawnBullet } from './combat.js';
import { covers, footOf } from './front.js';
import { boostOf, paceOf } from './overcharge.js';
import { shieldMark } from './shields.js';
import { updateSiegeGun } from './siegeguns.js';
import { feetAt, heightAt, lineOfSight, shotBlocked, wallBetween, wallsAround } from './terrain.js';

export { breakable, damageSentry, endSentry, footOf };

const R = STRIKE_RULES.sentry;

/** Set up a turret of a strike's or the town's kind at (x, y), `up` over the ground there. Without `ammo` in its def it never runs dry, without `hp` nothing harms it. brow: it stands before the edge of a wall, up on it; post: which gun of a fortress it is; patched: put together again after an earlier night; given: the ship sent it by itself, so it takes no place among those called. */
export function addSentry(world, def, x, y, { aim = 0, up = 0, stand = false, town = false, place = null, post = null, patched = false, brow = false, given = false } = {}) {
  const { ammo = Infinity, hp = Infinity, radius = R.radius } = def, id = world.nextId++;
  const s = { id, x, y, up, stand, def, kind: def.gun, radius, ammo, maxAmmo: ammo, ...platesFor(def, hp), town, place, post, patched, given, aim, front: aim, spin: 0, firing: false, kills: 0,
    target: null, cd: 0, empty: false, overcharge: 0, look: town ? world.rng.next() * R.idle : 0, dead: false, end: null };
  if (s.kind === 'siege' || s.kind === 'turret') s.side = -1; // the barrel that fired last, of two
  if (s.kind === 'siege') Object.assign(s, { pitch: 0, laid: 0, mark: null });
  s.brow = brow;
  s.walls = wallsAround(world.map, x, y, def.range ?? 0, brow ? footOf(world, s) : null);
  world.sentries.push(s);
  return s;
}

/** A turret the player called; one too many sends the oldest away. */
export function callSentry(world, def, x, y, aim) {
  const called = world.sentries.filter((s) => !s.town && !s.given && !s.dead);
  if (called.length >= R.maxCalled) endSentry(called[0], 'replaced');
  return addSentry(world, def, x, y, { aim });
}

/** Can one walk right up to it? Not where it stands up on a wall. */
export const onFoot = (s) => !s.up || s.stand;

/** Can the swarm get at it from the ground at (x, y)? Not at one on a wall from the foot of it. */
export const reachable = (world, s, x, y) => breakable(s) && footOf(world, s) - heightAt(world.map, x, y) < R.climb;

/**
 * The nearest enemy it can see and whose body it gets through from where it stands, for a weak spot makes no target of a giant (the higher above it, the taller the things between them it looks over); one off to the side of the barrels counts as farther, so it sweeps the crowd instead of
 * jumping about, and one with less armour than the turret `prefers` much farther. The town's guns leave what is dug in alone; those that the player calls, which reach as far as one sees, leave whoever sleeps asleep.
 */
function pickTarget(world, s) {
  const ux = Math.cos(s.aim), uy = Math.sin(s.aim);
  const { ap, prefers = 0 } = s.def, blast = s.kind === 'rocket', foot = footOf(world, s);
  const sees = (e) => (s.def.fall || lineOfSight(world.map, s.x, s.y, e.x, e.y, R.over + Math.max(0, foot - heightAt(world.map, e.x, e.y)) / 2)) && clearTo(world, s, e);
  const found = []; // [how far it counts as, whom], within the rings looked at and not found hidden yet
  const add = (from2, to2) => (e) => {
    const d2 = dist2(e.x, e.y, s.x, s.y);
    if (e.dead || d2 > to2 || d2 <= from2 || !covers(s, e.x, e.y) || !(blast ? canHurt(ap, e, true) : getsThrough(ap, e, s.x, s.y, 'body'))) return;
    const { armor, static: dugIn } = ENEMIES[e.type];
    if (s.town ? dugIn || e.post?.spared : e.post) return; // spared: those are the player's (director/prelude.js)
    const d = Math.sqrt(d2) + 1e-6;
    found.push([d * (armor < prefers ? R.beneath : 1) * (1 + R.swing * (1 - ((e.x - s.x) * ux + (e.y - s.y) * uy) / d)), e]);
  };
  const [first, wider] = R.rings, { range } = s.def;
  for (let from = 0, to = Math.min(first, range); ; from = to, to = Math.min(to * wider, range)) {
    world.forEnemiesNear(s.x, s.y, to, add(from ? from * from : -1, to * to));
    found.sort((a, b) => b[0] - a[0]);
    while (found.length && (to === range || found.at(-1)[0] <= to)) { // nobody farther out counts as nearer than that
      const [, e] = found.pop();
      if (sees(e)) return e;
    }
    if (to === range) return null;
  }
}

/** Where on its target it aims: at the soft spot, or at the body when it is a `plain` one. */
const aimsAt = (s, t) => markOn(t, s.def.plain ? 'body' : 'soft', s.x, s.y);

/** How far over its barrels the mark on a target is, for one that is `dist` away, and how they have to be tilted for it. */
const riseTo = (world, s, t) => feetAt(world.map, t.x, t.y, ENEMIES[t.type].height) + aimsAt(s, t).up - footOf(world, s) - muzzleOf(s);
const slopeTo = (world, s, t, dist) => Math.atan2(riseTo(world, s, t), Math.max(dist - aimsAt(s, t).rim, 1));
const tiltTo = (world, s, t, dist) => clamp(slopeTo(world, s, t, dist) + ((s.def.fall ?? 0) * dist) / (2 * speedOf(s) ** 2), ...(R[s.kind].tilt ?? R.tilt));

/** How fast its rounds fly; a gun that reaches far has a `speed` and a `spread` of its own, and lobs them: `fall`. */
const speedOf = ({ def, kind }) => def.rocketSpeed ?? def.speed ?? R[kind].bulletSpeed;

/** Is the way of a lobbed round to t free, over the ground and everything that stops rounds? */
function clearArc(world, s, t) {
  const { map } = world, dx = t.x - s.x, dy = t.y - s.y, dist = Math.hypot(dx, dy), z0 = footOf(world, s) + muzzleOf(s), z1 = z0 + riseTo(world, s, t), n = Math.ceil(dist / R.arcStep);
  const rise = (s.def.fall * (dist / speedOf(s)) ** 2) / 2;
  for (let i = 1; i < n; i++) {
    const k = i / n, x = s.x + dx * k, y = s.y + dy * k, up = lerp(z0, z1, k) + rise * k * (1 - k) - heightAt(map, x, y);
    if (up < 0 || shotBlocked(map, x, y, up)) return false;
  }
  return true;
}

/** Is no wall in the way of its rounds? One up on a wall leaves alone what it would have to look down on more steeply than its barrels go. */
function clearTo(world, s, t) {
  if (s.mount) return true;
  if (s.def.fall) return clearArc(world, s, t);
  const z = footOf(world, s) + muzzleOf(s), steep = s.brow && slopeTo(world, s, t, Math.hypot(t.x - s.x, t.y - s.y)) < (R[s.kind].tilt ?? R.tilt)[0];
  return !steep && !wallBetween(s.walls, s.x, s.y, z, t.x, t.y, z + riseTo(world, s, t));
}

/** Keep a living target; look for a better one now and then, and for the next one at once. */
function updateTarget(world, s, dt) {
  s.look -= dt;
  if (s.target?.dead) { s.target = null; s.look = 0; }
  if (s.look > 0) return;
  s.target = pickTarget(world, s) ?? shieldMark(world, s.x, s.y, s.def.range);
  if (s.target && !clearTo(world, s, s.target)) s.target = null;
  s.look = s.target ? R.retarget : s.town ? R.idle : R.look;
}

/** How high its barrels are above the ground: one on a carrier's roof (s.mount) says so itself. */
const muzzleOf = ({ def, kind }) => def.height ?? R[kind].height;

/** Swing toward where the target will be; returns how far off the barrels still are (rad) and its distance. */
function aimAt(world, s, dt) {
  const t = s.target, speed = speedOf(s), mark = aimsAt(s, t);
  const flight = Math.hypot(t.x - s.x, t.y - s.y) / speed;
  const x = t.x + mark.x + t.vx * flight, y = t.y + mark.y + t.vy * flight;
  const off = angleDiff(s.aim, Math.atan2(y - s.y, x - s.x)), rate = R[s.kind].turnRate ?? R.turnRate, turn = clamp(off, -rate * dt, rate * dt);
  s.aim += turn;
  const dist = Math.hypot(x - s.x, y - s.y);
  s.pitch = tiltTo(world, s, t, dist);
  return [Math.abs(off - turn), dist];
}

function fire(world, s, dist) {
  const { def, kind, target } = s, { fall = 0 } = def, G = R[kind], speed = speedOf(s), body = ENEMIES[target.type].radius, { up, rim } = aimsAt(s, target);
  const gap = dist - body - 1, reach = G.ahead * Math.cos(s.pitch), ahead = clamp(gap, 0, reach), close = gap < reach; // up against the barrels: the round starts beside it, at the height it aims for
  const a = s.aim + (world.rng.next() - 0.5) * (def.spread ?? G.spread), cx = Math.cos(a), cy = Math.sin(a);
  if (s.side) s.side = -s.side;
  const beside = (s.side ?? 0) * (G.beside ?? 0), x = s.x + cx * ahead - cy * beside, y = s.y + cy * ahead + cx * beside, d = Math.max(dist - ahead, 1);
  const tz = feetAt(world.map, target.x, target.y, ENEMIES[target.type].height) + up, z = close ? tz : footOf(world, s) + muzzleOf(s) + Math.tan(s.pitch) * ahead;
  const rise = kind === 'rocket' ? d : Math.max(d - rim, 1); // a round is at that height where it meets the body
  const shot = { x, y, z, vx: cx * speed, vy: cy * speed, vz: ((tz - z) * speed) / rise + (fall * rise) / (2 * speed), fall, damage: def.damage * boostOf(s), knock: G.knock, radius: G.radius,
    owner: 'sentry', from: s, pierce: def.pierce, ap: def.ap, life: def.range / speed };
  if (kind === 'rocket') Object.assign(shot, { rocket: true, splash: def.splash, source: def.source, life: d / speed, tx: x + cx * d, ty: y + cy * d });
  spawnBullet(world, shot);
  s.ammo--;
  world.events.emit('sentryShot', { id: s.id, x: s.x, y: s.y, up: s.up, aim: a, pitch: s.pitch, kind, side: s.side, spin: s.spin, town: s.town });
}

/** So much of all its rounds more for a gun that can be filled again. */
export function refill(s, share) {
  if (s.def.refills) s.ammo = Math.min(s.maxAmmo, s.ammo + s.maxAmmo * share);
}

/** Has it nothing left to fire? Once empty it waits until there is a little more than the first round. */
function runsDry(world, s) {
  const dry = s.def.refills && (s.empty ? s.ammo < s.maxAmmo * POSITIONS.again : s.ammo < 1);
  if (dry === s.empty || !s.def.refills) return s.empty;
  s.empty = dry;
  world.events.emit(dry ? 'gunEmpty' : 'gunRefilled', { x: s.x, y: s.y, up: s.up });
  if (dry) Object.assign(s, { target: null, spin: 0, firing: false });
  return dry;
}

function updateSentry(world, s, dt) {
  if (runsDry(world, s)) return;
  if (s.mount) ({ x: s.x, y: s.y } = s.mount);
  updateTarget(world, s, dt);
  s.spin = clamp(s.spin + (s.target ? dt / R.spinUp : -dt / R.spinDown), 0, 1);
  s.cd = Math.max(s.cd - dt, -dt); // the part of a step a round came late counts toward the next one
  s.firing = false;
  if (!s.target) return;
  const [off, dist] = aimAt(world, s, dt), pace = s.kind === 'gun' ? s.spin : 1;
  s.firing = off < R.aimTol && pace >= R.fireAt;
  if (!s.firing || s.cd > 0) return;
  if (!clearTo(world, s, s.target)) { s.look = 0; s.firing = false; return; } // it has run behind something
  s.cd += 1 / (s.def.rate * pace * paceOf(s));
  fire(world, s, dist);
}

export function updateSentries(world, dt) {
  const keep = [];
  for (const s of world.sentries) {
    if (s.ammo <= 0 && !s.def.refills) endSentry(s, 'spent');
    if (s.dead) {
      world.events.emit('sentryEnd', { id: s.id, x: s.x, y: s.y, up: s.mount ? undefined : s.up, aim: s.aim, name: s.def.name, kind: s.kind, kills: s.kills, town: s.town, place: s.place, cause: s.end });
      continue;
    }
    if (s.kind === 'siege') updateSiegeGun(world, s, dt);
    else updateSentry(world, s, dt);
    keep.push(s);
  }
  world.sentries = keep;
}

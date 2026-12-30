// The great guns of a fortress (a turret of kind 'siege', DEFENCE.turrets.siege): they lob shells by themselves over their front (`arc`), and what gets beside or behind them is safe from them. The
// nearest of the giants goes before everything, from as far off as they reach; of all others they rather take what is large and what is far off, the thickest of the tide (tide.js) above all, and leave to the small guns what is
// near. Never at anything near the player's side, nor so near that their own blast would reach them. A shell strikes the machine it lands on, now and then on its weak point (ALLY_AI.weakAim), and bursts
// around it. For a few small ones nobody mans them: they are silent until the first giant is within their reach or, on the first night, until they are ordered to (director/rampart.js; world.gunsAwake, event gunsWake {x, y}), then all of them swing and open fire.
import { ALLY_AI, ENEMIES, ENEMY_AI } from '../config/index.js';
import { angleDiff, clamp, dist2, lerp, norm, smoothstep } from '../core/math.js';
import { damageEnemy, explode, heavyOne, hitFactor, markOn, partAimedAt, spotFrom, thickest } from './combat.js';
import { covers, footOf } from './front.js';
import { fallsOn } from './hull.js';
import { boostOf, loadOf } from './overcharge.js';
import { heightAt } from './terrain.js';

const LOOKS = 12; // at how many of the crowd it looks
const INTO = 0.6; // a shell strikes a large body so far before its middle, share of its radius
const SLOWED = 0.25; // share of its speed it keeps for that moment (ENEMY_AI.slowRecover)

/** May a shell of s fall on (x, y), `high` over the ground there, within its reach and `clear` of the player's side? Its barrels are not lowered to what is right under it. */
function fits(world, s, x, y, clear, high = 0) {
  const { reach: [least, most] } = s.def, d2 = dist2(s.x, s.y, x, y), p = world.player;
  const drop = footOf(world, s) + s.def.muzzle.up - heightAt(world.map, x, y) - high;
  return d2 > least * least && d2 < most * most && drop < -Math.tan(s.def.pitch[0]) * Math.sqrt(d2) && covers(s, x, y) && dist2(x, y, p.x, p.y) > clear * clear && !world.allies.some((a) => !a.dead && dist2(x, y, a.x, a.y) < clear * clear);
}

/** What it can be laid on: {e (of the field) or x, y (of the tide), vx, vy, high (over the ground, where a shell is to strike it), r (so far before its middle), weak (on its weak point), clear (as fits() has it)}. */
const markOf = (at, clear) => ({ e: null, vx: 0, vy: 0, high: 0, r: 0, weak: false, clear, ...at });

/** The nearest of the giants on the field that may be fired at, by the edge of its body, or null. */
function nearestGiant(world, s) {
  const { clear: [, clear] } = s.def;
  let best = null, least = Infinity;
  for (const e of world.bigEnemies) {
    const { boss, static: dugIn, radius } = ENEMIES[e.type];
    if (e.dead || dugIn || !boss) continue;
    const d = Math.hypot(e.x - s.x, e.y - s.y) - radius;
    if (d >= least || !fits(world, s, e.x, e.y, clear, markOn(e, 'body').up)) continue;
    best = e;
    least = d;
  }
  if (!best || best === s.mark?.e) return best && s.mark;
  const weak = world.rng.chance(ALLY_AI.weakAim);
  return markOf({ e: best, weak, high: markOn(best, spotFrom(best, s.x, s.y, weak), s.x, s.y).up, r: ENEMIES[best.type].radius * INTO }, clear);
}

/** What a mark of this size (units) at (x, y) is worth to it: the farther off the more (`favours`). */
function worth({ x: sx, y: sy, def: { favours: { far, near } } }, size, x, y) {
  return size * lerp(near, 1, smoothstep(...far, Math.hypot(x - sx, y - sy)));
}

/** How many stand within r of e. */
function crowdAt(world, { x, y }, r) {
  let n = 0;
  world.forEnemiesNear(x, y, r, (o) => { if (!o.dead && dist2(o.x, o.y, x, y) < r * r) n++; });
  return n;
}

/** A giant, or else what is worth the most to it: a large machine on the field or still on its way in, the thickest of the tide, or one of the crowd; null where there is nobody. */
function pickMark(world, s) {
  const { rng, enemies } = world, { heavy, splash, favours, clear: [clear, near] } = s.def, may = (x, y) => fits(world, s, x, y, clear);
  const giant = nearestGiant(world, s);
  if (giant) return giant;
  const crowdWorth = (n) => favours.crowd * Math.sqrt(n);
  let best = null, top = 0;
  const offer = (size, { x, y }, isOpen, make) => {
    const v = worth(s, size, x, y);
    if (v <= top || !isOpen()) return;
    top = v;
    best = make();
  };
  for (const e of enemies) {
    const { mass, static: dugIn, radius } = ENEMIES[e.type];
    if (e.dead || dugIn || mass < heavy) continue;
    offer(radius, e, () => fits(world, s, e.x, e.y, near, markOn(e, 'body').up), () => markOf({ e, high: markOn(e, 'body').up, r: radius * INTO }, near));
  }
  const one = heavyOne(world, heavy, may), thick = thickest(world, splash, may);
  if (one) offer(ENEMIES[one.type].radius, one, () => true, () => markOf({ x: one.x, y: one.y, vx: one.ux * one.speed, vy: one.uy * one.speed }, clear));
  if (thick) offer(crowdWorth(thick.n), thick, () => true, () => markOf({ x: thick.x, y: thick.y }, clear));
  for (let i = 0; i < LOOKS && enemies.length; i++) {
    const e = rng.pick(enemies);
    if (!e.dead) offer(crowdWorth(crowdAt(world, e, splash)), e, () => may(e.x, e.y), () => markOf({ e }, clear));
  }
  return best;
}

/** Can it still be fired at? */
function holds(world, s, { e, x, y, high, clear }) {
  return e ? !e.dead && fits(world, s, e.x, e.y, clear, high) : fits(world, s, x, y, clear);
}

/** Where a shell that is fired now meets it: {x, y, high}. What is on the field is followed step by step, what is still on its way in goes on as it was seen. */
function meets(s, m, dt) {
  if (!m.e) {
    m.x += m.vx * dt;
    m.y += m.vy * dt;
  }
  const { x, y, vx, vy } = m.e ?? m, t = Math.hypot(x - s.x, y - s.y) / s.def.speed, mx = x + vx * t, my = y + vy * t, d = Math.hypot(mx - s.x, my - s.y) || 1;
  return { x: mx - ((mx - s.x) / d) * m.r, y: my - ((my - s.y) / d) * m.r, high: m.high };
}

/** How the barrel that fires next has to point {aim, pitch} for the flight of its shell to begin along it: it stands `beside` the middle of the gun, and the shell falls by `gravity` on its way. */
function laying(world, s, { x, y, high }) {
  const { muzzle: { up, ahead, beside }, speed, gravity, pitch: [low, top] } = s.def, d = Math.hypot(x - s.x, y - s.y), t = d / speed;
  const drop = heightAt(world.map, x, y) + high - footOf(world, s) - up;
  let pitch = 0;
  for (let i = 0; i < 4; i++) { // the muzzle is nearer to the mark the lower the barrel points
    const way = Math.max(1, d - ahead * Math.cos(pitch));
    pitch = Math.atan((drop - ahead * Math.sin(pitch) + (gravity * t * t) / 2) / way);
  }
  return { aim: Math.atan2(y - s.y, x - s.x) - Math.asin(clamp((-s.side * beside) / d, -1, 1)), pitch: clamp(pitch, low, top) };
}

/** Does the first giant come within their reach? */
function wake(world, { x, y, def: { reach: [, most] } }) {
  const one = world.bigEnemies.find((e) => !e.dead && ENEMIES[e.type].boss && !ENEMIES[e.type].static && dist2(x, y, e.x, e.y) < most * most);
  if (one) wakeGreat(world, one);
}

/** They are manned: from now on all of them swing and fire. (x, y): at what they were called for. */
export function wakeGreat(world, { x, y }) {
  if (world.gunsAwake) return;
  world.gunsAwake = true;
  for (const s of world.sentries) if (s.kind === 'siege') s.look = 0;
  world.events.emit('gunsWake', { x, y });
}

/** The largest machine whose body (x, y) lies in, or null. */
function under(world, x, y) {
  let found = null;
  world.forEnemiesNear(x, y, ENEMY_AI.bigRadius, (e) => {
    const { radius } = ENEMIES[e.type];
    if (!e.dead && dist2(e.x, e.y, x, y) < radius * radius && radius > (found ? ENEMIES[found.type].radius : 0)) found = e;
  });
  return found;
}

/** A giant feels it: it checks its step, whatever it is about goes on. Event: siegeHit {id, x, y, lift, weak (on the weak point)}. */
function jar(world, e, at) {
  e.slow = Math.min(e.slow, SLOWED);
  world.events.emit('siegeHit', { id: e.id, enemy: e.type, ...at });
}

/** A shell comes down: the machine it lands on takes it whole, on the part it was laid on, and who stands around it the blast. */
function burst(world, s, { x, y, high, boost, weak }) {
  const { splash, damage, ap, blast, apBlast, knock } = s.def, e = under(world, x, y), lift = high || fallsOn(world, x, y);
  if (e) {
    const [nx, ny] = norm(e.x - s.x, e.y - s.y), { share, bounce } = hitFactor(e, ap, partAimedAt(e, s.x, s.y, spotFrom(e, s.x, s.y, weak)), false);
    if (!bounce) damageEnemy(world, e, damage * boost * share, nx, ny, knock, 'sentry', false, s);
    if (ENEMIES[e.type].boss) jar(world, e, { x, y, lift, weak: share > 1 });
  }
  explode(world, x, y, splash, blast * boost, { ap: apBlast, knock, friendly: true, noSelf: true, source: 'siege', owner: 'sentry', from: s, struck: e, lift });
}

/** How far the barrel on this `side` (-1 left, 1 right) is with its loading, 0 as it fires .. 1 as it fires again: it has the time of two shots for that, for they take turns. */
export function loadingOf(s, side) {
  const u = s.load ? 1 - s.cd / s.load : 1;
  return s.side === side ? u / 2 : (1 + u) / 2;
}

/** Its shells {x, y, high (over the ground, where they strike), t (s until it lands), boost (× their damage), weak (laid on the weak point)} are on their way whatever becomes of the gun. */
function landShells(world, s, dt) {
  if (!s.shells?.length) return;
  s.shells = s.shells.filter((b) => {
    b.t -= dt;
    if (b.t > 0) return true;
    burst(world, s, b);
    return false;
  });
}

function fire(world, s, { x, y, high }, weak) {
  const { def } = s, d = Math.hypot(x - s.x, y - s.y), delay = d / def.speed, off = def.spread * d, tx = x + world.rng.range(-off, off), ty = y + world.rng.range(-off, off);
  (s.shells ??= []).push({ x: tx, y: ty, high, t: delay, boost: boostOf(s), weak });
  s.side = -s.side;
  world.events.emit('sentryShot', { side: s.side, id: s.id, x: s.x, y: s.y, up: s.up, aim: s.aim, pitch: s.pitch, kind: 'siege', spin: 0, town: s.town, tx, ty, high, delay });
}

/** Which mark it is laid on: one as soon as the smoke has cleared (`rest`), looked over again `last` s before the shot, for the crowd has moved on by then, and at once when that is gone. s.laid: for how long. */
function choose(world, s, dt) {
  const { def: { rest, last } } = s, gone = s.mark && !holds(world, s, s.mark);
  s.look -= dt;
  s.laid += dt;
  if (s.look > 0 && !gone) return;
  const mark = pickMark(world, s);
  if (mark !== s.mark) s.laid = 0;
  s.mark = mark;
  s.look = !mark ? rest : s.cd > last ? s.cd - last : 2 * last;
}

/**
 * It is laid on its next mark while it loads, follows it, and fires once it has borne on it for `lay` s. s.cd: s to its next shot, s.load: s it was when it last fired; s.side: the barrel that fired last; s.mark: what it is laid on (markOf), null right after a shot;
 * its aim and pitch stay as they were then.
 */
export function updateSiegeGun(world, s, dt) {
  const { def } = s;
  landShells(world, s, dt);
  s.firing = false;
  s.cd = Math.max(0, s.cd - dt * loadOf(s));
  if (!world.gunsAwake) {
    s.look -= dt;
    if (s.look > 0 || world.rampart) return; // on the first night they wait for the order
    s.look = 1;
    return wake(world, s);
  }
  choose(world, s, dt);
  if (!s.mark) return;
  const at = meets(s, s.mark, dt), to = laying(world, s, at), swing = angleDiff(s.aim, to.aim), lift = to.pitch - s.pitch, most = def.turn * dt;
  s.aim += clamp(swing, -most, most);
  s.pitch += clamp(lift, -most, most);
  if (Math.abs(swing) > most || Math.abs(lift) > most) s.laid = 0;
  if (s.cd > 0 || s.laid < def.lay) return;
  s.firing = true;
  s.cd = s.load = (s.hp < s.maxHp * def.worn.below ? def.worn.every : def.every) * world.rng.range(0.85, 1.15);
  fire(world, s, at, s.mark.weak);
  s.mark = null;
  s.look = def.rest;
}

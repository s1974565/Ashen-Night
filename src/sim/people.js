// People at work whom one can lose (PEOPLE): the crews at the power complex; those who only wait to get away are residents.js. They work, walk, wait, and when it comes to it they run, no faster than people do:
// along the ways out, round machines and out from under strikes. Any machine that touches one has it with one blow, and a blast kills whoever stands in it. Nobody gets up again.
//
// world.people: {list [person], exits [{x, y, way}], lost, panic (one sets off the next), turn (which slice is looked at next)}, null on nights without.
// person: {x, y, state work | haul | wait | startled (it has seen what comes and stands there) | run | back | down | gone | aboard, face, v (its speed now), step (how far it has walked: the gait), pose (what its hands do: 0 nothing, 1 carries, 2 waves, 3 hammers,
// 4 welds), coat, tall, post {x, y, face} (where it works), to {x, y} | null (the other end of its way with a load), run, wait (s until it starts), t (s it has run), ax, ay (what it shrinks from),
// fell (time), up (over the ground: on its way down from a cab), cover {x, y} (what it makes for first), hide, trip (s it still crouches there, lies there), shun {x, y, r, until} | null (the strike it gets out of), hauls, laden, rest (one that carries: whether it has its load, s it stands), home (its state before it ran), dead, hp, radius}. A machine can be after one (`tk` 'person').
// Events: personDown {x, y, n (how many by now), struck (by the player's strikes)}.
import { ENEMIES, ENEMY_AI, PEOPLE as P } from '../config/index.js';
import { clamp, dist2 } from '../core/math.js';
import { domeAgainst } from './domes.js';
import { obstaclesNear, resolveObstacles } from './terrain.js';

export const createPeople = () => ({ list: [], exits: [], lost: 0, panic: false, turn: 0 });

/** On its feet out there: neither down, nor safe, nor at the controls of a machine. */
const upright = (p) => p.state !== 'down' && p.state !== 'gone' && p.state !== 'aboard';

/** Somebody turns up. spec: {x, y, face?, state?, pose?, coat?, tall?, to?}; every number that is left out is drawn from rng. */
export function addPerson(world, { x, y, face = 0, state = 'work', pose = 0, coat, tall, to = null, group = 0 }, rng = world.rng) {
  const p = { x, y, state, face, v: 0, step: rng.next() * 6, pose, coat: coat ?? 0xd8782a, tall: tall ?? rng.range(0.94, 1.07), post: { x, y, face }, to, group,
    walk: rng.range(...P.walk), fast: rng.range(...P.run), wait: Infinity, t: 0, ax: 0, ay: 0, calm: 0, least: Infinity, up: 0, from: null, cover: null, hide: 0, trip: 0, hunt: rng.next(), fell: 0, fellA: 0, exit: null, dead: false, hp: 1, radius: P.radius };
  world.people.list.push(p);
  return p;
}

/** Ways out: places [{x, y}] where whoever gets there is safe. The way to each is found the first time somebody needs it. */
export function setExits(world, exits) {
  world.people.exits = exits.map(({ x, y }) => ({ x, y, way: null }));
}

/** How many stand where test(x, y) is true. */
export function peopleAt(world, test) {
  let n = 0;
  if (world.people) for (const p of world.people.list) if (upright(p) && test(p.x, p.y)) n++;
  return n;
}

/** The way out for somebody at (x, y): near, and not past what came in at `from`. */
function exitFor({ exits }, p, from) {
  let best = null, least = Infinity;
  for (const e of exits) {
    const d = Math.hypot(e.x - p.x, e.y - p.y) || 1, fx = from ? from.x - p.x : 0, fy = from ? from.y - p.y : 0, f = Math.hypot(fx, fy) || 1;
    const toward = from ? Math.max(0, ((e.x - p.x) * fx + (e.y - p.y) * fy) / (d * f)) : 0, cost = d * (1 + 1.5 * toward);
    if (cost < least) { least = cost; best = e; }
  }
  return best;
}

/** `p` drops everything and runs, after a moment. for: s it takes to understand. */
function flee(world, p, from, after) {
  if (p.state === 'run') return;
  if (p.state === 'startled') { p.wait = Math.min(p.wait, after); return; }
  const { rng } = world, frozen = rng.chance(P.freeze.share);
  p.home ??= p.state === 'back' ? 'work' : p.state;
  Object.assign(p, { state: 'startled', v: 0, calm: 0, from: { x: from.x, y: from.y }, wait: after + (frozen ? rng.range(...P.freeze.for) : 0), hide: rng.chance(P.hide.share) ? rng.range(...P.hide.for) : 0, cover: null });
  p.exit = exitFor(world.people, p, from);
}

/** Behind what is near, seen from where it comes: {x, y}, or null. */
function coverFor({ map }, p) {
  let best = null, least = Infinity;
  obstaclesNear(map, p.x, p.y, P.hide.reach, (o) => {
    if (o.dead || (o.height ?? 0) < 13) return;
    const fx = o.x - p.from.x, fy = o.y - p.from.y, l = Math.hypot(fx, fy) || 1, out = Math.min(o.r ?? Infinity, Math.hypot(o.hw ?? 0, o.hh ?? 0) || Infinity);
    if (!(out > 7 && out < 60)) return;
    const x = o.x + (fx / l) * (out + 7), y = o.y + (fy / l) * (out + 7), d = Math.hypot(x - p.x, y - p.y);
    if (d < least) { least = d; best = { x, y }; }
  });
  return least < P.hide.reach ? best : null;
}

/** It has understood, and runs. */
function setOff(world, p) {
  Object.assign(p, { state: 'run', wait: Infinity, t: 0 });
  p.cover = p.hide ? coverFor(world, p) : null;
  if (!p.cover) p.hide = 0;
  if (world.people.panic) for (const o of world.people.list) if (upright(o) && o.state !== 'run' && o.state !== 'startled' && dist2(o.x, o.y, p.x, p.y) < P.alarm.near ** 2) flee(world, o, p.from, 0.1 + 0.6 * world.rng.next());
}

/** Whoever is within `reach` of a machine behind the line at `from` runs, before it is beside them. */
export function warnPeople(world, from, reach = P.alarm.sight) {
  for (const p of world.people?.list ?? []) if (upright(p) && p.state !== 'run' && p.state !== 'startled' && dist2(p.x, p.y, from.x, from.y) < reach ** 2) flee(world, p, from, world.rng.range(...P.startle) * 0.6);
}

/** Everybody runs who stands where `who(p)` says so (everybody, when left out), away from `from` {x, y}. */
export function scatter(world, from, who = null) {
  const { people, rng } = world;
  if (!people) return;
  people.panic = true;
  for (const p of people.list) if (upright(p) && p.state !== 'run' && p.state !== 'startled' && (!who || who(p))) flee(world, p, from, rng.range(...P.startle));
}

/** Sirens for a strike on its way to (x, y): whoever is within r of it gets out of there, until `until`. */
export function alarmPeople(world, x, y, r, until) {
  const at = { x, y, r, until };
  for (const p of world.people?.list ?? []) if (upright(p) && dist2(p.x, p.y, x, y) < r ** 2) { p.shun = at; flee(world, p, at, world.rng.range(...P.startle) * 0.5); }
}

/** So many of those one can lose are dead, whoever they were; struck: by a strike of the player's. */
export function countLost({ stats, ward }, struck, n = 1) {
  stats.peopleLost += n;
  if (!struck) return;
  stats.peopleStruck += n;
  if (ward) ward.struck += n;
}

/** One of them falls and does not get up. */
export function killPerson(world, p, from, struck = false) {
  if (!upright(p)) return;
  const { events, people } = world;
  Object.assign(p, { state: 'down', dead: true, hp: 0, v: 0, fell: world.time, fellA: from ? Math.atan2(p.y - from.y, p.x - from.x) : p.face });
  people.lost++;
  countLost(world, struck);
  events.emit('personDown', { x: p.x, y: p.y, n: people.lost, struck });
}

/** A blast at (x, y): struck when the player called it down. */
export function blastPeople(world, x, y, r, struck) {
  if (!world.people) return;
  const reach = (r * P.blast) ** 2;
  for (const p of world.people.list) if (upright(p) && dist2(p.x, p.y, x, y) < reach) killPerson(world, p, { x, y }, struck);
}

const SEEN = { near: 0, least: Infinity, x: 0, y: 0, hit: null, hunters: 0 };
let who = null;

/** Look at one machine near `who`: what it shrinks from, whether it has been caught. */
function eye(e) {
  const def = ENEMIES[e.type], dx = who.x - e.x, dy = who.y - e.y, d2 = dx * dx + dy * dy, reach = P.away.reach + def.radius;
  if (e.dead || d2 > reach * reach || (def.flying && e.z > ENEMY_AI.contactZ) || e.emerge > 0) return;
  const d = Math.sqrt(d2) || 1, w = 1 - d / reach;
  if (!def.static) { SEEN.near++; SEEN.least = Math.min(SEEN.least, d - def.radius); }
  SEEN.x += (dx / d) * w * w;
  SEEN.y += (dy / d) * w * w;
  if (e.target === who) SEEN.hunters++;
  if (d < def.radius + P.touch && !(e.stun > 0)) SEEN.hit = e;
}

/** A machine turns on somebody close to it. */
function hunt(world, p) {
  let left = P.hunt.each - SEEN.hunters;
  if (left <= 0) return;
  world.forEnemiesNear(p.x, p.y, P.hunt.reach, (e) => {
    const { flying, static: rooted, boss, damage } = ENEMIES[e.type];
    if (left <= 0 || e.dead || flying || rooted || boss || !damage || e.tk === 'person' || dist2(e.x, e.y, p.x, p.y) > P.hunt.reach ** 2 || !world.rng.chance(P.hunt.chance)) return;
    e.target = p;
    e.tk = 'person';
    e.grip = null;
    e.march = false;
    e.retarget = 2.5;
    left--;
  });
}

/** What somebody sees, one slice of them a step. */
function look(world, p, dt) {
  Object.assign(SEEN, { near: 0, least: Infinity, x: 0, y: 0, hit: null, hunters: 0 });
  who = p;
  world.forEnemiesNear(p.x, p.y, P.away.reach, eye);
  if (SEEN.hit && !domeAgainst(world, p.x, p.y, SEEN.hit)) return killPerson(world, p, SEEN.hit);
  p.least = SEEN.least;
  p.ax = SEEN.x;
  p.ay = SEEN.y;
  if (p.shun) {
    const { x, y, r, until } = p.shun, dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy) || 1;
    if (world.time > until || d > r + 60) p.shun = null;
    else { p.ax += (dx / d) * 1.6; p.ay += (dy / d) * 1.6; }
  }
  p.calm = SEEN.near ? 0 : p.calm + dt;
  if (p.state === 'run' && !p.trip && !p.hide && p.t > 0.5 && world.rng.chance((SEEN.near ? P.trip.chased : P.trip.rate) * dt)) p.trip = world.rng.range(...P.trip.for);
  if (!SEEN.near) return;
  if ((p.hunt -= dt) <= 0) {
    p.hunt = P.hunt.every;
    hunt(world, p);
  }
  if (p.state !== 'run' && p.state !== 'startled' && SEEN.least < P.alarm.outside) flee(world, p, { x: p.x - p.ax * 100, y: p.y - p.ay * 100 }, 0.2 + 0.5 * world.rng.next());
}

const turn = (p, a, by) => { let d = a - p.face; d -= Math.PI * 2 * Math.round(d / (Math.PI * 2)); p.face += clamp(d, -by, by); };

/** `v` units/s toward (dx, dy), out of what stands in the way. */
function walk(world, p, dx, dy, v, dt) {
  const l = Math.hypot(dx, dy) || 1;
  p.v = v;
  p.x += (dx / l) * v * dt;
  p.y += (dy / l) * v * dt;
  p.step += v * dt;
  turn(p, Math.atan2(dy, dx), 9 * dt);
}

/** To what it hides behind, and down there for a while; false once it is over. */
function takeCover(world, p, dt) {
  const { cover } = p, dx = cover.x - p.x, dy = cover.y - p.y;
  if (p.least < P.hide.till || p.t > 8) return false;
  if (!cover.there) {
    if (dx * dx + dy * dy < 14 ** 2 || p.t > 4) cover.there = true;
    walk(world, p, dx, dy, p.fast, dt);
    resolveObstacles(world.map, p, P.radius);
    return true;
  }
  p.v = 0;
  turn(p, Math.atan2(p.from.y - p.y, p.from.x - p.x), 5 * dt);
  return (p.hide -= dt) > 0;
}

function run(world, p, dt) {
  if (p.trip) { p.trip = Math.max(0, p.trip - dt); p.v = 0; return; }
  if (p.cover) { p.t += dt; if (takeCover(world, p, dt)) return; Object.assign(p, { cover: null, hide: 0, t: 0 }); }
  const { exit } = p, tired = p.t > P.tire.after ? P.tire.to : 1;
  p.t += dt;
  if (!exit) return;
  const dx = exit.x - p.x, dy = exit.y - p.y;
  if (dx * dx + dy * dy < P.arrive ** 2) {
    p.state = 'gone';
    p.v = 0;
    return;
  }
  const near = dx * dx + dy * dy < 90 ** 2, l = Math.hypot(dx, dy) || 1, [ux, uy] = near || !exit.ready ? [dx / l, dy / l] : exit.way.dir(p.x, p.y);
  const a = P.away.weight;
  const gx = ux + p.ax * a, gy = uy + p.ay * a, off = near ? 0 : P.weave * Math.sin(p.t * 3.1 + p.fast * 7), c = Math.cos(off), s = Math.sin(off);
  walk(world, p, gx * c - gy * s, gx * s + gy * c, p.fast * tired, dt);
  if (!near) resolveObstacles(world.map, p, P.radius);
  if (!world.ward?.broken && !world.ward?.within && !p.shun && p.calm > 3) Object.assign(p, { state: 'back', wait: Infinity, t: 0 }); // it was only a stray one
}

/** Back to the post at a walk. */
function goBack(world, p, dt) {
  const { x, y, face } = p.post, dx = x - p.x, dy = y - p.y;
  if (dx * dx + dy * dy < 100) return Object.assign(p, { x, y, v: 0, state: p.home ?? 'work', face });
  walk(world, p, dx, dy, p.walk * 1.3, dt);
  resolveObstacles(world.map, p, P.radius);
}

/** To and fro with a load: out with it, back without. */
function haul(world, p, dt) {
  if (p.rest > 0) { p.rest -= dt; p.v = 0; return; }
  const goal = p.laden === false ? p.post : p.to, dx = goal.x - p.x, dy = goal.y - p.y;
  if (dx * dx + dy * dy > 49) return walk(world, p, dx, dy, p.walk, dt);
  p.laden = p.laden === false;
  p.pose = p.laden ? 1 : 0;
  p.rest = 1 + 2 * ((p.step * 0.37) % 1);
}

export function updatePeople(world, dt) {
  const { people, player: q } = world;
  if (!people) return;
  for (const e of people.exits) { // the ways out are found a little at a time, from the first moment on
    e.way ??= world.nav.toward(e);
    e.ready ||= people.list.length > 0 && people.list.every((p) => !upright(p) || e.way.ready(p.x, p.y));
  }
  const { list } = people, n = P.slices, shy = q.mode === 'dropping' || q.z > 20 ? 0 : q.radius + P.radius;
  people.turn = (people.turn + 1) % n;
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    if (!upright(p)) continue;
    if (i % n === people.turn) look(world, p, dt * n);
    if (!upright(p)) continue;
    if (p.state === 'startled') {
      turn(p, Math.atan2(p.from.y - p.y, p.from.x - p.x), 7 * dt);
      p.up = Math.max(0, p.up - P.climb * dt);
      if ((p.wait -= dt) <= 0 && !p.up) setOff(world, p);
    }
    if (p.state === 'run') run(world, p, dt);
    else if (p.state === 'back') goBack(world, p, dt);
    else if (p.state === 'haul') haul(world, p, dt);
    else p.v = 0;
    if (shy && upright(p)) {
      const dx = p.x - q.x, dy = p.y - q.y, d2 = dx * dx + dy * dy;
      if (d2 < shy * shy) { const d = Math.sqrt(d2) || 1; p.x += (dx / d) * (shy - d); p.y += (dy / d) * (shy - d); }
    }
  }
}

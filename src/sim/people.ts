import * as swatch from '../theme/materials.ts';
import type { Pair, Enemy, Person, People, Inside, World, PersonOptions } from './types.ts';
import type { Point } from '../core/math.ts';
// People at work whom one can lose (PEOPLE): the crews at the power complex; those who only wait to get away are residents.ts. They work, walk, wait, and when it comes to it they run, no faster than people do:
// along the ways out, round machines and out from under strikes. Any machine that touches one has it with one blow, and a blast kills whoever stands in it. Nobody gets up again.
//
// world.people: {list [person], exits [{x, y, way}], lost, panic (one sets off the next), turn (which slice is looked at next)}, null on nights without.
// person: {x, y, state work | haul | wait | startled (it has seen what comes and stands there) | run | back | down | gone | aboard, face, v (its speed now), step (how far it has walked: the gait), pose (what its hands do: 0 nothing, 1 carries, 2 waves, 3 hammers,
// 4 welds), coat, tall, post {x, y, face} (where it works), to {x, y} | null (the other end of its way with a load), run, wait (s until it starts), t (s it has run), ax, ay (what it shrinks from),
// fell (time), up (over the ground: on its way down from a cab), cover {x, y} (what it makes for first), hide, trip (s it still crouches there, lies there), shun {x, y, r, until} | null (the strike it gets out of), hauls, laden, rest (one that carries: whether it has its load, s it stands), home (its state before it ran), dead, hp, radius}. A machine can be after one (`tk` 'person').
// Events: personDown {x, y, n (how many by now), struck (by the player's strikes)}.
import { ENEMIES, ENEMY_AI, PEOPLE as P } from '../config/index.ts';
import { clamp, dist2 } from '../core/math.ts';
import { domeAgainst } from './domes.ts';
import { obstaclesNear, resolveObstacles } from './terrain.ts';

export const createPeople = (): People => ({ list: [], exits: [], lost: 0, panic: false, turn: 0 });

/** On its feet out there: neither down, nor safe, nor at the controls of a machine. */
const upright = (person: Person) => person.state !== 'down' && person.state !== 'gone' && person.state !== 'aboard';

/** Somebody turns up. spec: {x, y, face?, state?, pose?, coat?, tall?, to?}; every number that is left out is drawn from rng. */
export function addPerson(world: World, { x: worldX, y: worldY, face = 0, state = 'work', pose = 0, coat, tall, to = null, group = 0 }: PersonOptions, rng = world.rng) {
  const person: Person = { x: worldX, y: worldY, state, face, v: 0, step: rng.next() * 6, pose, coat: coat ?? swatch.orange668, tall: tall ?? rng.range(0.94, 1.07), post: { x: worldX, y: worldY, face }, to, group,
    walk: rng.range(...P.walk as Pair), fast: rng.range(...P.run as Pair), wait: Infinity, t: 0, ax: 0, ay: 0, calm: 0, least: Infinity, up: 0, from: null, cover: null, hide: 0, trip: 0, hunt: rng.next(), fell: 0, fellA: 0, exit: null, dead: false, hp: 1, radius: P.radius };
  world.people!.list.push(person);
  return person;
}

/** Ways out: places [{x, y}] where whoever gets there is safe. The way to each is found the first time somebody needs it. */
export function setExits(world: World, exits: Point[]) {
  world.people!.exits = exits.map(({ x: worldX, y: worldY }) => ({ x: worldX, y: worldY, way: null }));
}

/** How many stand where test(x, y) is true. */
export function peopleAt(world: World, test: Inside) {
  let count = 0;
  if (world.people) for (const person of world.people.list) if (upright(person) && test(person.x, person.y)) count++;
  return count;
}

/** The way out for somebody at (x, y): near, and not past what came in at `from`. */
function exitFor({ exits }: People, person: Person, from?: Point) {
  let best = null, least = Infinity;
  for (const exit of exits) {
    const distance = Math.hypot(exit.x - person.x, exit.y - person.y) || 1, fx = from ? from.x - person.x : 0, fy = from ? from.y - person.y : 0, distanceFrom = Math.hypot(fx, fy) || 1;
    const toward = from ? Math.max(0, ((exit.x - person.x) * fx + (exit.y - person.y) * fy) / (distance * distanceFrom)) : 0, cost = distance * (1 + 1.5 * toward);
    if (cost < least) { least = cost; best = exit; }
  }
  return best;
}

/** `p` drops everything and runs, after a moment. for: s it takes to understand. */
function flee(world: World, person: Person, from: Point, after: number) {
  if (person.state === 'run') return;
  if (person.state === 'startled') { person.wait = Math.min(person.wait, after); return; }
  const { rng } = world, frozen = rng.chance(P.freeze.share);
  person.home ??= person.state === 'back' ? 'work' : person.state;
  Object.assign(person, {
    state: 'startled', v: 0, calm: 0, from: { x: from.x, y: from.y },
    wait: after + (frozen ? rng.range(...P.freeze.for as Pair) : 0),
    hide: rng.chance(P.hide.share) ? rng.range(...P.hide.for as Pair) : 0, cover: null
  });
  person.exit = exitFor(world.people!, person, from);
}

/** Behind what is near, seen from where it comes: {x, y}, or null. */
function coverFor({ map }: World, person: Person) {
  let best = null, least = Infinity;
  obstaclesNear(map, person.x, person.y, P.hide.reach, (obstacle) => {
    if (obstacle.dead || (obstacle.height ?? 0) < 13) return;
    const fx = obstacle.x - person.from!.x, fy = obstacle.y - person.from!.y, magnitude = Math.hypot(fx, fy) || 1, out = Math.min(
      obstacle.r ?? Infinity, Math.hypot(obstacle.hw ?? 0, obstacle.hh ?? 0) || Infinity
    );
    if (!(out > 7 && out < 60)) return;
    const worldX = obstacle.x + (fx / magnitude) * (out + 7), worldY = obstacle.y + (fy / magnitude) * (out + 7), distance = Math.hypot(worldX - person.x, worldY - person.y);
    if (distance < least) { least = distance; best = { x: worldX, y: worldY }; }
  });
  return least < P.hide.reach ? best : null;
}

/** It has understood, and runs. */
function setOff(world: World, person: Person) {
  Object.assign(person, { state: 'run', wait: Infinity, t: 0 });
  person.cover = person.hide ? coverFor(world, person) : null;
  if (!person.cover) person.hide = 0;
  if (world.people!.panic) for (const otherPerson of world.people!.list) if (upright(otherPerson) && otherPerson.state !== 'run' && otherPerson.state !== 'startled' && dist2(otherPerson.x, otherPerson.y, person.x, person.y) < P.alarm.near ** 2) flee(world, otherPerson, person.from!, 0.1 + 0.6 * world.rng.next());
}

/** Whoever is within `reach` of a machine behind the line at `from` runs, before it is beside them. */
export function warnPeople(world: World, from: Point, reach = P.alarm.sight) {
  for (const person of world.people?.list ?? []) if (upright(person) && person.state !== 'run' && person.state !== 'startled' && dist2(person.x, person.y, from.x, from.y) < reach ** 2) flee(world, person, from, world.rng.range(...P.startle as Pair) * 0.6);
}

/** Everybody runs who stands where `who(p)` says so (everybody, when left out), away from `from` {x, y}. */
export function scatter(world: World, from: Point, who: ((person: Person) => boolean) | null = null) {
  const { people, rng } = world;
  if (!people) return;
  people.panic = true;
  for (const person of people.list) if (upright(person) && person.state !== 'run' && person.state !== 'startled' && (!who || who(person))) flee(world, person, from, rng.range(...P.startle as Pair));
}

/** Sirens for a strike on its way to (x, y): whoever is within r of it gets out of there, until `until`. */
export function alarmPeople(world: World, worldX: number, worldY: number, radius: number, until: number) {
  const at = { x: worldX, y: worldY, r: radius, until };
  for (const person of world.people?.list ?? []) if (upright(person) && dist2(person.x, person.y, worldX, worldY) < radius ** 2) { person.shun = at; flee(
    world, person, at, world.rng.range(...P.startle as Pair) * 0.5
  ); }
}

/** So many of those one can lose are dead, whoever they were; struck: by a strike of the player's. */
export function countLost({ stats, ward }: World, struck: boolean, count = 1) {
  stats.peopleLost += count;
  if (!struck) return;
  stats.peopleStruck += count;
  if (ward) ward.struck += count;
}

/** One of them falls and does not get up. */
export function killPerson(world: World, person: Person, from: Point, struck = false) {
  if (!upright(person)) return;
  const { events, people } = world;
  Object.assign(person, { state: 'down', dead: true, hp: 0, v: 0, fell: world.time, fellA: from ? Math.atan2(person.y - from.y, person.x - from.x) : person.face });
  people!.lost++;
  countLost(world, struck);
  events.emit('personDown', { x: person.x, y: person.y, n: people!.lost, struck });
}

/** A blast at (x, y): struck when the player called it down. */
export function blastPeople(world: World, worldX: number, worldY: number, radius: number, struck: boolean) {
  if (!world.people) return;
  const reach = (radius * P.blast) ** 2;
  for (const person of world.people.list) if (upright(person) && dist2(person.x, person.y, worldX, worldY) < reach) killPerson(world, person, { x: worldX, y: worldY }, struck);
}

const SEEN = { near: 0, least: Infinity, x: 0, y: 0, hit: null as Enemy | null, hunters: 0 };
let who: Person | null = null;

/** Look at one machine near `who`: what it shrinks from, whether it has been caught. */
function eye(enemy: Enemy) {
  const def = ENEMIES[enemy.type], dx = who!.x - enemy.x, dy = who!.y - enemy.y, d2 = dx * dx + dy * dy, reach = P.away.reach + def.radius;
  if (enemy.dead || d2 > reach * reach || (def.flying && enemy.z > ENEMY_AI.contactZ) || enemy.emerge > 0) return;
  const distance = Math.sqrt(d2) || 1, weight = 1 - distance / reach;
  if (!def.static) { SEEN.near++; SEEN.least = Math.min(SEEN.least, distance - def.radius); }
  SEEN.x += (dx / distance) * weight * weight;
  SEEN.y += (dy / distance) * weight * weight;
  if (enemy.target === who) SEEN.hunters++;
  if (distance < def.radius + P.touch && !(enemy.stun > 0)) SEEN.hit = enemy;
}

/** A machine turns on somebody close to it. */
function hunt(world: World, person: Person) {
  let left = P.hunt.each - SEEN.hunters;
  if (left <= 0) return;
  world.forEnemiesNear(person.x, person.y, P.hunt.reach, (enemy) => {
    const { flying, static: rooted, boss, damage } = ENEMIES[enemy.type];
    if (left <= 0 || enemy.dead || flying || rooted || boss || !damage || enemy.tk === 'person' || dist2(enemy.x, enemy.y, person.x, person.y) > P.hunt.reach ** 2 || !world.rng.chance(P.hunt.chance)) return;
    enemy.target = person;
    enemy.tk = 'person';
    enemy.grip = null;
    enemy.march = false;
    enemy.retarget = 2.5;
    left--;
  });
}

/** What somebody sees, one slice of them a step. */
function look(world: World, person: Person, dt: number) {
  Object.assign(SEEN, { near: 0, least: Infinity, x: 0, y: 0, hit: null, hunters: 0 });
  who = person;
  world.forEnemiesNear(person.x, person.y, P.away.reach, eye);
  if (SEEN.hit && !domeAgainst(world, person.x, person.y, SEEN.hit)) return killPerson(world, person, SEEN.hit);
  person.least = SEEN.least;
  person.ax = SEEN.x;
  person.ay = SEEN.y;
  if (person.shun) {
    const { x: worldX, y: worldY, r: radius, until } = person.shun, dx = person.x - worldX, dy = person.y - worldY, distance = Math.hypot(dx, dy) || 1;
    if (world.time > until || distance > radius + 60) person.shun = null;
    else { person.ax += (dx / distance) * 1.6; person.ay += (dy / distance) * 1.6; }
  }
  person.calm = SEEN.near ? 0 : person.calm + dt;
  if (person.state === 'run' && !person.trip && !person.hide && person.t > 0.5 && world.rng.chance((SEEN.near ? P.trip.chased : P.trip.rate) * dt)) person.trip = world.rng.range(...P.trip.for as Pair);
  if (!SEEN.near) return;
  if ((person.hunt -= dt) <= 0) {
    person.hunt = P.hunt.every;
    hunt(world, person);
  }
  if (person.state !== 'run' && person.state !== 'startled' && SEEN.least < P.alarm.outside) flee(world, person, { x: person.x - person.ax * 100, y: person.y - person.ay * 100 }, 0.2 + 0.5 * world.rng.next());
}

const turn = (person: Person, angle: number, by: number) => { let difference = angle - person.face; difference -= Math.PI * 2 * Math.round(difference / (Math.PI * 2)); person.face += clamp(difference, -by, by); };

/** `v` units/s toward (dx, dy), out of what stands in the way. */
function walk(world: World, person: Person, dx: number, dy: number, speed: number, dt: number) {
  const magnitude = Math.hypot(dx, dy) || 1;
  person.v = speed;
  person.x += (dx / magnitude) * speed * dt;
  person.y += (dy / magnitude) * speed * dt;
  person.step += speed * dt;
  turn(person, Math.atan2(dy, dx), 9 * dt);
}

/** To what it hides behind, and down there for a while; false once it is over. */
function takeCover(world: World, person: Person, dt: number) {
  const cover = person.cover!, dx = cover.x - person.x, dy = cover.y - person.y;
  if (person.least < P.hide.till || person.t > 8) return false;
  if (!cover.there) {
    if (dx * dx + dy * dy < 14 ** 2 || person.t > 4) cover.there = true;
    walk(world, person, dx, dy, person.fast, dt);
    resolveObstacles(world.map, person, P.radius);
    return true;
  }
  person.v = 0;
  turn(person, Math.atan2(person.from!.y - person.y, person.from!.x - person.x), 5 * dt);
  return (person.hide -= dt) > 0;
}

function run(world: World, person: Person, dt: number) {
  if (person.trip) { person.trip = Math.max(0, person.trip - dt); person.v = 0; return; }
  if (person.cover) { person.t += dt; if (takeCover(world, person, dt)) return; Object.assign(person, { cover: null, hide: 0, t: 0 }); }
  const { exit } = person, tired = person.t > P.tire.after ? P.tire.to : 1;
  person.t += dt;
  if (!exit) return;
  const dx = exit.x - person.x, dy = exit.y - person.y;
  if (dx * dx + dy * dy < P.arrive ** 2) {
    person.state = 'gone';
    person.v = 0;
    return;
  }
  const near = dx * dx + dy * dy < 90 ** 2, magnitude = Math.hypot(dx, dy) || 1, [ux, uy] = near || !exit.ready ? [dx / magnitude, dy / magnitude] : exit.way!.dir(person.x, person.y);
  const weight = P.away.weight;
  const gx = ux + person.ax * weight, gy = uy + person.ay * weight, off = near ? 0 : P.weave * Math.sin(person.t * 3.1 + person.fast * 7), cosine = Math.cos(off), sine = Math.sin(off);
  walk(world, person, gx * cosine - gy * sine, gx * sine + gy * cosine, person.fast * tired, dt);
  if (!near) resolveObstacles(world.map, person, P.radius);
  if (!world.ward?.broken && !world.ward?.within && !person.shun && person.calm > 3) Object.assign(person, { state: 'back', wait: Infinity, t: 0 }); // it was only a stray one
}

/** Back to the post at a walk. */
function goBack(world: World, person: Person, dt: number) {
  const { x: worldX, y: worldY, face } = person.post, dx = worldX - person.x, dy = worldY - person.y;
  if (dx * dx + dy * dy < 100) return Object.assign(person, { x: worldX, y: worldY, v: 0, state: person.home ?? 'work', face });
  walk(world, person, dx, dy, person.walk * 1.3, dt);
  resolveObstacles(world.map, person, P.radius);
}

/** To and fro with a load: out with it, back without. */
function haul(world: World, person: Person, dt: number) {
  if (person.rest! > 0) { person.rest! -= dt; person.v = 0; return; }
  const goal = person.laden === false ? person.post : person.to!, dx = goal.x - person.x, dy = goal.y - person.y;
  if (dx * dx + dy * dy > 49) return walk(world, person, dx, dy, person.walk, dt);
  person.laden = person.laden === false;
  person.pose = person.laden ? 1 : 0;
  person.rest = 1 + 2 * ((person.step * 0.37) % 1);
}

export function updatePeople(world: World, dt: number) {
  const { people, player } = world;
  if (!people) return;
  for (const exit of people.exits) { // the ways out are found a little at a time, from the first moment on
    exit.way ??= world.nav.toward(exit);
    exit.ready ||= people.list.length > 0 && people.list.every((person) => !upright(person) || exit.way!.ready(person.x, person.y));
  }
  const { list } = people, count = P.slices, shy = player.mode === 'dropping' || player.z > 20 ? 0 : player.radius + P.radius;
  people.turn = (people.turn + 1) % count;
  for (let index = 0; index < list.length; index++) {
    const person = list[index];
    if (!upright(person)) continue;
    if (index % count === people.turn) look(world, person, dt * count);
    if (!upright(person)) continue;
    if (person.state === 'startled') {
      turn(person, Math.atan2(person.from!.y - person.y, person.from!.x - person.x), 7 * dt);
      person.up = Math.max(0, person.up - P.climb * dt);
      if ((person.wait -= dt) <= 0 && !person.up) setOff(world, person);
    }
    if (person.state === 'run') run(world, person, dt);
    else if (person.state === 'back') goBack(world, person, dt);
    else if (person.state === 'haul') haul(world, person, dt);
    else person.v = 0;
    if (shy && upright(person)) {
      const dx = person.x - player.x, dy = person.y - player.y, d2 = dx * dx + dy * dy;
      if (d2 < shy * shy) { const distance = Math.sqrt(d2) || 1; person.x += (dx / distance) * (shy - distance); person.y += (dy / distance) * (shy - distance); }
    }
  }
}

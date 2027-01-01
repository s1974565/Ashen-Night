import type { Rng } from '../../core/rng.ts';
import type { Point } from '../../core/math.ts';
import type { Person, World } from '../types.ts';
import type { Aim, Job, WorksPlan } from '../terrain.ts';
import type { Crew, Dozer, Works } from './types.ts';
// The power complex on the second night (WORKS, map.anchors.works). Nobody ever attacked it. The wall around it was welded together today; behind it the crews who work there go on building all night
// long, and what they finish stands and fires. While the wall holds no strike falls among them (ward.ts). Once the swarm is through it they drop everything and run for the shelters, and what they
// have finished by then is the second line. The core, the control building and the two pieces of plant beside it, is closed to strikes all night: whatever gets in there has to be shot.
//
// world.works: {pieces [{o (obstacle), warned}], holes (how many have fallen), crews [{jobs, at (index of the one in hand), done (0..1 of it), hands [person], total}], share (0..1 of everything), jobs
// (how many are finished), of, dozers [{x, y, aim, v, job, crew, driver, t, blade 0..1}], cranes [person at the controls of one, with its cab], stopped (nobody works any more), lost (how much of the core is gone)}.
// Events: outerWarn {x, y, share}, outerHole {x, y, n}, worksStep {kind, x, y, n, of}, worksGun {x, y}, worksDone {}, siren {x, y, t}, coreLost {name, x, y, left}, plantHit {name, x, y} (something is at one of the core, at most every `W.hitEvery` s), complexStart {}; and those of ward.ts and people.ts.
import { PEOPLE, STRONGPOINT, STRUCTURES, WORKS, WORKS_LOOK } from '../../config/index.ts';
import { clamp, dist2 } from '../../core/math.ts';
import { hitObstacle } from '../combat.ts';
import { addPerson, createPeople, scatter, setExits, warnPeople } from '../people.ts';
import { addSentry } from '../sentries.ts';
import { addSite } from '../sites.ts';
import { addGroup } from '../squad/state.ts';
import { raiseCamp, stowCamps } from '../terrain.ts';
import { setupWard } from '../ward.ts';
import { nowWarned, takeCare, tend } from './care.ts';
import { holdOut } from './holdout.ts';

/** The place `beside` a job along the line and `ahead` of it (outward). */
const spot = ({ x: positionX, y: positionY, aim }: Aim, beside: number, ahead: number) => ({
  x: positionX - Math.sin(aim) * beside + Math.cos(aim) * ahead,
  y: positionY + Math.cos(aim) * beside + Math.sin(aim) * ahead
});
const facing = (from: Point, to: Point) => Math.atan2(to.y - from.y, to.x - from.x);
const jobAt = (crew: Crew) => crew.jobs[crew.at];
const partsUp = (job: Job, done: number) => (job.camps.length ? clamp(Math.ceil(done * job.camps.length), 0, job.camps.length) : 0);

/** Where hand i of n stands at a job, which way they look and what they do: [beside, ahead, pose]. */
const STANDS = {
  pit: [[-40, 18, 3], [40, 18, 4], [-24, -44, 0], [28, -42, 3], [0, 46, 4], [-66, -10, 2], [62, -16, 3], [14, 52, 0]],
  wall: [[-46, -20, 4], [-20, -20, 3], [6, -20, 3], [30, -21, 4], [52, -20, 0], [-6, -52, 2], [-34, 22, 3], [24, 22, 4], [44, -46, 0]],
  bank: [[-70, -46, 2], [40, -40, 3], [-20, -42, 3], [72, -38, 0]],
};

/** Everybody of a crew goes to the job in hand; at nightfall they are there already. */
function takeUp(crew: Crew, depot: Point, there: boolean) {
  const job = jobAt(crew), stands = STANDS[job.kind as keyof typeof STANDS];
  crew.hands.forEach((person, index) => {
    const [beside, ahead, pose] = stands[index % stands.length], at = spot(job, beside, ahead), post = { ...at, face: facing(at, pose === 2 ? depot : job) };
    if (person.dead || person.state === 'gone') return;
    person.post = post;
    person.pose = person.hauls ? person.pose : pose;
    if (there) Object.assign(person, at, { face: post.face });
    else if (person.state === 'work' || person.state === 'haul' || person.state === 'back') Object.assign(person, { state: 'back', home: person.hauls ? 'haul' : 'work', laden: true });
    else person.home = person.hauls ? 'haul' : 'work';
  });
}

function setupCrews(world: World, { crews }: WorksPlan, rng: Rng) {
  const { coats } = WORKS_LOOK, depot = world.map.obstacles.filter((obstacle) => obstacle.kind === 'truck').sort((obstacle, otherObstacle) => Math.hypot(
    obstacle.x - crews[0].jobs[0].x, obstacle.y - crews[0].jobs[0].y
  ) - Math.hypot(otherObstacle.x - crews[0].jobs[0].x, otherObstacle.y - crews[0].jobs[0].y));
  return crews.map(({ work, jobs }, index) => {
    const crew: Crew = { jobs, at: 0, done: jobs[0].done, hands: [], total: work, depot: depot[index % Math.min(2, depot.length)] ?? jobs[0] };
    for (let otherIndex = 0; otherIndex < work; otherIndex++) {
      const person = addPerson(world, { x: 0, y: 0, coat: coats[(index + otherIndex) % coats.length], group: index }, rng);
      person.hauls = otherIndex >= 2 && otherIndex % 4 === 2 && jobs[0].kind !== 'bank';
      if (person.hauls) Object.assign(person, { state: 'haul', pose: 1, to: { x: crew.depot.x + (otherIndex - 4) * 6, y: crew.depot.y - 30 } });
      crew.hands.push(person);
    }
    takeUp(crew, crew.depot, true);
    return crew;
  });
}

export function setupWorks(world: World) {
  const { map, rng } = world, at = map.anchors.works!, { ring, core, exits, heads } = at, hp = WORKS.hp[world.difficulty as keyof typeof WORKS.hp];
  world.mission.lean = WORKS.lean;
  world.heads = heads.map((coordinates) => [...coordinates]);
  stowCamps(map);
  for (const { kind, x: positionX, y: positionY } of core) {
    const { name, radius, hp: full } = STRUCTURES[kind];
    takeCare(addSite(world, { kind, name, x: positionX, y: positionY, radius, hp: full }), STRONGPOINT.care);
  }
  for (const { aim, ...point } of map.strongpoint ?? []) addSentry(world, STRONGPOINT.gun, point.x, point.y, { ...point, aim, town: true, place: map.name });
  world.people = createPeople();
  setExits(world, exits.map(([positionX, positionY]) => ({ x: positionX, y: positionY })));
  const crews = setupCrews(world, at, rng), jobs = crews.flatMap((crew) => crew.jobs), of = jobs.reduce((sum, job) => sum + WORKS.weight[job.kind as keyof typeof WORKS.weight], 0);
  const works: Works = world.works = { pieces: map.obstacles.filter((obstacle) => obstacle.style === 'plant' || obstacle.style === 'plantgate').map((obstacle) => ({ o: Object.assign(obstacle, { hp, maxHp: hp }), warned: 0 })), holes: 0,
    crews, share: 0, jobs: 0, of: jobs.length, weight: of, dozers: [], cranes: [], stopped: false, done: false, lost: 0, told: false, nextHit: 0 };
  for (const crew of crews) {
    const job = jobAt(crew);
    for (const id of job.camps.slice(0, partsUp(job, crew.done))) raiseCamp(map, id);
    if (job.kind !== 'bank') continue;
    const driver = addPerson(world, { x: job.x, y: job.y, state: 'aboard', coat: WORKS_LOOK.coats[0] }, rng);
    works.dozers.push(drive({ x: 0, y: 0, aim: 0, v: 0, job, crew: crew, driver, t: rng.next() * 8, blade: 1 }, 0));
  }
  for (const obstacle of map.obstacles) if (obstacle.style === 'rigcrane') works.cranes.push(Object.assign(
    addPerson(world, { x: obstacle.x, y: obstacle.y, state: 'aboard', coat: WORKS_LOOK.coats[3] }, rng),
    { cab: obstacle }
  ));
  works.share = shareOf(works);
  setupWard(world, {
    cores: [
      ...core.map(({ kind, x: positionX, y: positionY, r: radius }) => ({
        x: positionX, y: positionY, r: radius, why: 'plant', lasts: true,
        live: (world: World) => world.structures.some((structure) => structure.kind === kind && structure.hp > 0)
      })),
      ...crews.map((crew) => ({
        get x() { return jobAt(crew).x; }, get y() { return jobAt(crew).y; }, r: 130, why: 'works',
        live: (world: World) => !world.works!.stopped && crew.hands.some((person) => !person.dead && person.state !== 'gone')
      })),
    ],
    inside: (positionX: number, positionY: number) => (positionX - ring.x) ** 2 + (positionY - ring.y) ** 2 < (ring.r - 40) ** 2,
  });
}

/** The machines of the player's side take their posts behind the wall. */
export function manWorks(world: World) {
  const { posts } = world.map.anchors.works!, held = world.allies.filter((ally) => ally.mode === 'hold');
  const groups = posts.map((aim) => addGroup(world, aim.x, aim.y));
  held.forEach((ally, index) => {
    const slot = Math.floor(((index + 0.5) / held.length) * posts.length), { x: positionX, y: positionY, aim } = posts[slot];
    ally.x = ally.ai.postX = ally.ai.gx = ally.ai.ox = positionX + ((index % 3) - 1) * 30;
    ally.y = ally.ai.postY = ally.ai.gy = ally.ai.oy = positionY;
    ally.facing = ally.aim = aim;
    ally.ai.group = groups[slot];
  });
}

/** How much of everything is done, 0..1. */
const shareOf = ({ crews, weight }: Works) => crews.reduce(
  (sum, crew) => sum + crew.jobs.reduce((progress, job, slot) => progress + WORKS.weight[job.kind as keyof typeof WORKS.weight] * (slot < crew.at ? 1 : slot === crew.at ? crew.done : 0), 0),
  0
) / weight;

/** To and fro before its bank: it pushes a load up to it, backs off, and lowers the blade again. */
function drive(dozer: Dozer, deltaTime: number) {
  const { haul, speed, hh, blade } = WORKS.bank, run = haul / speed, pause = 1.2, round = 2 * (run + pause);
  if (dozer.t + deltaTime >= round) dozer.lane = (dozer.lane ?? 0) + 2.1; // the next load beside the last
  dozer.t = (dozer.t + deltaTime) % round;
  const push = dozer.t < run, back = dozer.t >= run + pause && dozer.t < round - pause, ease = (offsetX: number) => offsetX * offsetX * (3 - 2 * offsetX);
  const near = push ? ease(dozer.t / run) : back ? 1 - ease((dozer.t - run - pause) / run) : dozer.t < run + pause ? 1 : 0, from = hh + blade + (1 - near) * haul;
  const at = spot(dozer.job, Math.sin(dozer.lane ?? 0) * 46, from);
  dozer.v = deltaTime ? Math.hypot(at.x - dozer.x, at.y - dozer.y) / deltaTime : 0;
  dozer.back = back;
  dozer.blade = back ? 0 : 1;
  return Object.assign(dozer, at, { aim: dozer.job.aim + Math.PI });
}

/** Whoever stands where a bulldozer drives is pushed aside. */
function clearOf(world: World, dozer: Dozer) {
  const radius = WORKS.dozer.half + 10, push = (point: Point, own: number) => {
    const dx = point.x - dozer.x, dy = point.y - dozer.y, distance = Math.hypot(dx, dy) || 1, least = radius + own;
    if (distance < least) { point.x += (dx / distance) * (least - distance); point.y += (dy / distance) * (least - distance); }
  };
  if ((world.player.z ?? 0) < WORKS.dozer.height) push(world.player, world.player.radius);
  for (const ally of world.allies) if (!ally.dead) push(ally, ally.radius);
}

function finish(world: World, works: Works, crew: Crew) {
  const job = jobAt(crew), { events } = world;
  works.jobs++;
  if (job.kind === 'pit') addSentry(world, WORKS.turret, job.x, job.y, { aim: job.aim, up: WORKS.pit.up, stand: true, town: true, place: world.map.name });
  events.emit('worksStep', { kind: job.kind, x: job.x, y: job.y, n: works.jobs, of: works.of });
  if (job.kind === 'pit') events.emit('worksGun', { x: job.x, y: job.y });
  if (crew.at + 1 >= crew.jobs.length) return;
  crew.at++;
  crew.done = jobAt(crew).done;
  takeUp(crew, crew.depot, false);
}

const atWork = (person: Person) => !person.dead && (person.state === 'work' || person.state === 'haul');

function build(world: World, works: Works, deltaTime: number) {
  for (const crew of works.crews) {
    const job = jobAt(crew);
    if (crew.done >= 1) continue;
    const before = partsUp(job, crew.done);
    crew.done = Math.min(1, crew.done + ((1 - job.done) * deltaTime * crew.hands.filter(atWork).length) / crew.total / job.takes);
    for (const id of job.camps.slice(before, partsUp(job, crew.done))) {
      const up = raiseCamp(world.map, id);
      world.events.emit('campUp', { x: up[0].x, y: up[0].y, ids: up.map((obstacle) => obstacle.id), dur: (job.takes / job.camps.length) * 0.55, works: true });
    }
    if (crew.done >= 1) finish(world, works, crew);
  }
  for (const dozer of works.dozers) {
    if (dozer.crew.done < 1 && atWork(dozer.crew.hands[0])) drive(dozer, deltaTime);
    else dozer.v = 0;
    clearOf(world, dozer);
  }
  works.share = shareOf(works);
  if (!works.done && works.jobs >= works.of) {
    works.done = true;
    world.events.emit('worksDone', {});
  }
}

/** The pieces of the wall: which are giving way and which have. */
function watchWall(world: World, works: Works, deltaTime: number) {
  for (const point of works.pieces) {
    const { o: obstacle } = point;
    if (point.gone) continue;
    if (obstacle.dead) {
      point.gone = true;
      world.events.emit('outerHole', { x: obstacle.x, y: obstacle.y, n: ++works.holes });
      if (!works.stopped) scatter(world, obstacle, (person) => dist2(person.x, person.y, obstacle.x, obstacle.y) < PEOPLE.alarm.hole ** 2);
      continue;
    }
    const share = obstacle.hp / obstacle.maxHp;
    if (nowWarned(point, share, WORKS.warnAt)) world.events.emit('outerWarn', { x: obstacle.x, y: obstacle.y, share });
  }
}

/** The swarm is through: tools down, sirens on, everybody runs. */
function giveUp(world: World, works: Works) {
  const { x: positionX, y: positionY } = world.ward!.brokenAt!;
  works.stopped = true;
  for (const dozer of works.dozers) {
    dozer.v = 0;
    if (dozer.driver.state === 'aboard') Object.assign(dozer.driver, spot(dozer, 26, -4), { state: 'work', face: dozer.aim, up: 17 });
  }
  for (const person of works.cranes) if (person.state === 'aboard') { // down the ladder on the side away from them
    const { x: cx, y: cy, hw = 20, hh = 20, dead } = person.cab, distance = Math.hypot(cx - positionX, cy - positionY) || 1, otherDistance = Math.hypot(hw, hh) + 4;
    Object.assign(person, { state: 'work', x: cx + ((cx - positionX) / distance) * otherDistance, y: cy + ((cy - positionY) / distance) * otherDistance, up: dead ? 0 : 24 });
  }
  world.events.emit('siren', { x: positionX, y: positionY, t: WORKS.siren });
  scatter(world, { x: positionX, y: positionY });
}

/** What is at the core. */
function watchCore(world: World, works: Works) {
  for (const structure of world.structures) {
    if (structure.hp > 0 && structure.hp < (structure.was ?? structure.hp) - 0.5 && world.time > works.nextHit) {
      works.nextHit = world.time + WORKS.hitEvery;
      world.events.emit('plantHit', { name: structure.name, x: structure.x, y: structure.y });
    }
    structure.was = structure.hp;
  }
}

/** With so much of the core gone the plant stands still, whatever is left of it. */
function countCore(world: World, works: Works) {
  const { structures: core } = world, gone = core.filter((structure) => structure.hp <= 0).length;
  if (gone <= works.lost) return;
  works.lost = gone;
  const structure = core.findLast((structure) => structure.hp <= 0);
  world.events.emit('coreLost', { name: structure!.name, x: structure!.x, y: structure!.y, left: Math.max(0, WORKS.lost - gone) });
  const plant = core.find((structure) => structure.kind === 'generator');
  if (gone < WORKS.lost || plant!.hp <= 0) return;
  plant!.hp = 0;
  works.lost++;
  world.events.emit('structureDown', { x: plant!.x, y: plant!.y, kind: plant!.kind, name: plant!.name });
}

const load = new Float32Array(WORKS.ring.pieces); // who presses on each piece, by weight

/** Nobody is pushed through a piece that stands, and all who press on it from outside wear it. */
function holdWall(world: World, { pieces }: Works, deltaTime: number) {
  const { ring } = world.map.anchors.works!, each = (Math.PI * 2) / pieces.length, PRESS = WORKS.press, at = (angle: number) => ((Math.round((angle + Math.PI / 2) / each) % pieces.length) + pieces.length) % pieces.length;
  load.fill(0);
  holdOut(
    world, { ...ring, thick: WORKS.ring.hh }, (angle) => !!pieces[at(angle)].o.dead,
    { reach: PRESS.reach, visit: (angle: number, mass: number) => { load[at(angle)] += Math.min(PRESS.most, mass); } }
  );
  pieces.forEach(({ o: obstacle }, index) => { if (load[index] && !obstacle.dead) hitObstacle(
    world, obstacle, load[index] * (1 + load[index] / PRESS.pack) * PRESS.push * deltaTime * world.diff.enemyDmg.allies, 'press', obstacle.x,
    obstacle.y, 'raw'
  ); });
}

export function updateWorks(world: World, deltaTime: number) {
  const works = world.works!;
  holdWall(world, works, deltaTime);
  for (const structure of world.structures) if (structure.hp > 0) tend(world, structure, deltaTime);
  watchWall(world, works, deltaTime);
  if (world.ward!.broken && !works.stopped) giveUp(world, works);
  if (!works.stopped && world.ward!.within) warnPeople(world, world.ward!.within);
  if (!works.stopped && !works.done) build(world, works, deltaTime);
  else for (const dozer of works.dozers) { dozer.v = 0; clearOf(world, dozer); }
  watchCore(world, works);
  countCore(world, works);
  if (!works.told && world.time >= WORKS.toldAt) {
    works.told = true;
    world.events.emit('complexStart', {});
  }
}

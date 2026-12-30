// The power complex on the second night (WORKS, map.anchors.works). Nobody ever attacked it. The wall around it was welded together today; behind it the crews who work there go on building all night
// long, and what they finish stands and fires. While the wall holds no strike falls among them (ward.js). Once the swarm is through it they drop everything and run for the shelters, and what they
// have finished by then is the second line. The core, the control building and the two pieces of plant beside it, is closed to strikes all night: whatever gets in there has to be shot.
//
// world.works: {pieces [{o (obstacle), warned}], holes (how many have fallen), crews [{jobs, at (index of the one in hand), done (0..1 of it), hands [person], total}], share (0..1 of everything), jobs
// (how many are finished), of, dozers [{x, y, aim, v, job, crew, driver, t, blade 0..1}], cranes [person at the controls of one, with its cab], stopped (nobody works any more), lost (how much of the core is gone)}.
// Events: outerWarn {x, y, share}, outerHole {x, y, n}, worksStep {kind, x, y, n, of}, worksGun {x, y}, worksDone {}, siren {x, y, t}, coreLost {name, x, y, left}, plantHit {name, x, y} (something is at one of the core, at most every `W.hitEvery` s), complexStart {}; and those of ward.js and people.js.
import { PEOPLE, STRONGPOINT, STRUCTURES, WORKS as W, WORKS_LOOK } from '../../config/index.js';
import { clamp, dist2 } from '../../core/math.js';
import { hitObstacle } from '../combat.js';
import { addPerson, createPeople, scatter, setExits, warnPeople } from '../people.js';
import { addSentry } from '../sentries.js';
import { addSite } from '../sites.js';
import { addGroup } from '../squad/state.js';
import { raiseCamp, stowCamps } from '../terrain.js';
import { setupWard } from '../ward.js';
import { nowWarned, takeCare, tend } from './care.js';
import { holdOut } from './holdout.js';

/** The place `beside` a job along the line and `ahead` of it (outward). */
const spot = ({ x, y, aim }, beside, ahead) => ({ x: x - Math.sin(aim) * beside + Math.cos(aim) * ahead, y: y + Math.cos(aim) * beside + Math.sin(aim) * ahead });
const facing = (from, to) => Math.atan2(to.y - from.y, to.x - from.x);
const jobAt = (crew) => crew.jobs[crew.at];
const partsUp = (job, done) => (job.camps.length ? clamp(Math.ceil(done * job.camps.length), 0, job.camps.length) : 0);

/** Where hand i of n stands at a job, which way they look and what they do: [beside, ahead, pose]. */
const STANDS = {
  pit: [[-40, 18, 3], [40, 18, 4], [-24, -44, 0], [28, -42, 3], [0, 46, 4], [-66, -10, 2], [62, -16, 3], [14, 52, 0]],
  wall: [[-46, -20, 4], [-20, -20, 3], [6, -20, 3], [30, -21, 4], [52, -20, 0], [-6, -52, 2], [-34, 22, 3], [24, 22, 4], [44, -46, 0]],
  bank: [[-70, -46, 2], [40, -40, 3], [-20, -42, 3], [72, -38, 0]],
};

/** Everybody of a crew goes to the job in hand; at nightfall they are there already. */
function takeUp(crew, depot, there) {
  const job = jobAt(crew), stands = STANDS[job.kind];
  crew.hands.forEach((p, i) => {
    const [beside, ahead, pose] = stands[i % stands.length], at = spot(job, beside, ahead), post = { ...at, face: facing(at, pose === 2 ? depot : job) };
    if (p.dead || p.state === 'gone') return;
    p.post = post;
    p.pose = p.hauls ? p.pose : pose;
    if (there) Object.assign(p, at, { face: post.face });
    else if (p.state === 'work' || p.state === 'haul' || p.state === 'back') Object.assign(p, { state: 'back', home: p.hauls ? 'haul' : 'work', laden: true });
    else p.home = p.hauls ? 'haul' : 'work';
  });
}

function setupCrews(world, { crews }, rng) {
  const { coats } = WORKS_LOOK, depot = world.map.obstacles.filter((o) => o.kind === 'truck').sort((a, b) => Math.hypot(a.x - crews[0].jobs[0].x, a.y - crews[0].jobs[0].y) - Math.hypot(b.x - crews[0].jobs[0].x, b.y - crews[0].jobs[0].y));
  return crews.map(({ work, jobs }, k) => {
    const crew = { jobs, at: 0, done: jobs[0].done, hands: [], total: work, depot: depot[k % Math.min(2, depot.length)] ?? jobs[0] };
    for (let i = 0; i < work; i++) {
      const p = addPerson(world, { x: 0, y: 0, coat: coats[(k + i) % coats.length], group: k }, rng);
      p.hauls = i >= 2 && i % 4 === 2 && jobs[0].kind !== 'bank';
      if (p.hauls) Object.assign(p, { state: 'haul', pose: 1, to: { x: crew.depot.x + (i - 4) * 6, y: crew.depot.y - 30 } });
      crew.hands.push(p);
    }
    takeUp(crew, crew.depot, true);
    return crew;
  });
}

export function setupWorks(world) {
  const { map, rng } = world, at = map.anchors.works, { ring, core, exits, heads } = at, hp = W.hp[world.difficulty];
  world.mission.lean = W.lean;
  world.heads = heads.map((p) => [...p]);
  stowCamps(map);
  for (const { kind, x, y } of core) {
    const { name, radius, hp: full } = STRUCTURES[kind];
    takeCare(addSite(world, { kind, name, x, y, radius, hp: full }), STRONGPOINT.care);
  }
  for (const { aim, ...p } of map.strongpoint ?? []) addSentry(world, STRONGPOINT.gun, p.x, p.y, { ...p, aim, town: true, place: map.name });
  world.people = createPeople();
  setExits(world, exits.map(([x, y]) => ({ x, y })));
  const crews = setupCrews(world, at, rng), jobs = crews.flatMap((c) => c.jobs), of = jobs.reduce((sum, j) => sum + W.weight[j.kind], 0);
  const works = world.works = { pieces: map.obstacles.filter((o) => o.style === 'plant' || o.style === 'plantgate').map((o) => ({ o: Object.assign(o, { hp, maxHp: hp }), warned: 0 })), holes: 0,
    crews, share: 0, jobs: 0, of: jobs.length, weight: of, dozers: [], cranes: [], stopped: false, done: false, lost: 0, told: false, nextHit: 0 };
  for (const c of crews) {
    const job = jobAt(c);
    for (const id of job.camps.slice(0, partsUp(job, c.done))) raiseCamp(map, id);
    if (job.kind !== 'bank') continue;
    const driver = addPerson(world, { x: job.x, y: job.y, state: 'aboard', coat: WORKS_LOOK.coats[0] }, rng);
    works.dozers.push(drive({ x: 0, y: 0, aim: 0, v: 0, job, crew: c, driver, t: rng.next() * 8, blade: 1 }, 0));
  }
  for (const o of map.obstacles) if (o.style === 'rigcrane') works.cranes.push(Object.assign(addPerson(world, { x: o.x, y: o.y, state: 'aboard', coat: WORKS_LOOK.coats[3] }, rng), { cab: o }));
  works.share = shareOf(works);
  setupWard(world, {
    cores: [
      ...core.map(({ kind, x, y, r }) => ({ x, y, r, why: 'plant', lasts: true, live: (w) => w.structures.some((s) => s.kind === kind && s.hp > 0) })),
      ...crews.map((c) => ({ get x() { return jobAt(c).x; }, get y() { return jobAt(c).y; }, r: 130, why: 'works', live: (w) => !w.works.stopped && c.hands.some((p) => !p.dead && p.state !== 'gone') })),
    ],
    inside: (x, y) => (x - ring.x) ** 2 + (y - ring.y) ** 2 < (ring.r - 40) ** 2,
  });
}

/** The machines of the player's side take their posts behind the wall. */
export function manWorks(world) {
  const { posts } = world.map.anchors.works, held = world.allies.filter((a) => a.mode === 'hold');
  const groups = posts.map((p) => addGroup(world, p.x, p.y));
  held.forEach((a, i) => {
    const k = Math.floor(((i + 0.5) / held.length) * posts.length), { x, y, aim } = posts[k];
    a.x = a.ai.postX = a.ai.gx = a.ai.ox = x + ((i % 3) - 1) * 30;
    a.y = a.ai.postY = a.ai.gy = a.ai.oy = y;
    a.facing = a.aim = aim;
    a.ai.group = groups[k];
  });
}

/** How much of everything is done, 0..1. */
const shareOf = ({ crews, weight }) => crews.reduce((sum, c) => sum + c.jobs.reduce((s, j, k) => s + W.weight[j.kind] * (k < c.at ? 1 : k === c.at ? c.done : 0), 0), 0) / weight;

/** To and fro before its bank: it pushes a load up to it, backs off, and lowers the blade again. */
function drive(d, dt) {
  const { haul, speed, hh, blade } = W.bank, run = haul / speed, pause = 1.2, round = 2 * (run + pause);
  if (d.t + dt >= round) d.lane = (d.lane ?? 0) + 2.1; // the next load beside the last
  d.t = (d.t + dt) % round;
  const push = d.t < run, back = d.t >= run + pause && d.t < round - pause, ease = (u) => u * u * (3 - 2 * u);
  const near = push ? ease(d.t / run) : back ? 1 - ease((d.t - run - pause) / run) : d.t < run + pause ? 1 : 0, from = hh + blade + (1 - near) * haul;
  const at = spot(d.job, Math.sin(d.lane ?? 0) * 46, from);
  d.v = dt ? Math.hypot(at.x - d.x, at.y - d.y) / dt : 0;
  d.back = back;
  d.blade = back ? 0 : 1;
  return Object.assign(d, at, { aim: d.job.aim + Math.PI });
}

/** Whoever stands where a bulldozer drives is pushed aside. */
function clearOf(world, d) {
  const r = W.dozer.half + 10, push = (b, own) => {
    const dx = b.x - d.x, dy = b.y - d.y, q = Math.hypot(dx, dy) || 1, least = r + own;
    if (q < least) { b.x += (dx / q) * (least - q); b.y += (dy / q) * (least - q); }
  };
  if ((world.player.z ?? 0) < W.dozer.height) push(world.player, world.player.radius);
  for (const a of world.allies) if (!a.dead) push(a, a.radius);
}

function finish(world, works, crew) {
  const job = jobAt(crew), { events } = world;
  works.jobs++;
  if (job.kind === 'pit') addSentry(world, W.turret, job.x, job.y, { aim: job.aim, up: W.pit.up, stand: true, town: true, place: world.map.name });
  events.emit('worksStep', { kind: job.kind, x: job.x, y: job.y, n: works.jobs, of: works.of });
  if (job.kind === 'pit') events.emit('worksGun', { x: job.x, y: job.y });
  if (crew.at + 1 >= crew.jobs.length) return;
  crew.at++;
  crew.done = jobAt(crew).done;
  takeUp(crew, crew.depot, false);
}

const atWork = (p) => !p.dead && (p.state === 'work' || p.state === 'haul');

function build(world, works, dt) {
  for (const c of works.crews) {
    const job = jobAt(c);
    if (c.done >= 1) continue;
    const before = partsUp(job, c.done);
    c.done = Math.min(1, c.done + ((1 - job.done) * dt * c.hands.filter(atWork).length) / c.total / job.takes);
    for (const id of job.camps.slice(before, partsUp(job, c.done))) {
      const up = raiseCamp(world.map, id);
      world.events.emit('campUp', { x: up[0].x, y: up[0].y, ids: up.map((o) => o.id), dur: (job.takes / job.camps.length) * 0.55, works: true });
    }
    if (c.done >= 1) finish(world, works, c);
  }
  for (const d of works.dozers) {
    if (d.crew.done < 1 && atWork(d.crew.hands[0])) drive(d, dt);
    else d.v = 0;
    clearOf(world, d);
  }
  works.share = shareOf(works);
  if (!works.done && works.jobs >= works.of) {
    works.done = true;
    world.events.emit('worksDone', {});
  }
}

/** The pieces of the wall: which are giving way and which have. */
function watchWall(world, works, dt) {
  for (const p of works.pieces) {
    const { o } = p;
    if (p.gone) continue;
    if (o.dead) {
      p.gone = true;
      world.events.emit('outerHole', { x: o.x, y: o.y, n: ++works.holes });
      if (!works.stopped) scatter(world, o, (q) => dist2(q.x, q.y, o.x, o.y) < PEOPLE.alarm.hole ** 2);
      continue;
    }
    const share = o.hp / o.maxHp;
    if (nowWarned(p, share, W.warnAt)) world.events.emit('outerWarn', { x: o.x, y: o.y, share });
  }
}

/** The swarm is through: tools down, sirens on, everybody runs. */
function giveUp(world, works) {
  const { x, y } = world.ward.brokenAt;
  works.stopped = true;
  for (const d of works.dozers) {
    d.v = 0;
    if (d.driver.state === 'aboard') Object.assign(d.driver, spot(d, 26, -4), { state: 'work', face: d.aim, up: 17 });
  }
  for (const p of works.cranes) if (p.state === 'aboard') { // down the ladder on the side away from them
    const { x: cx, y: cy, hw = 20, hh = 20, dead } = p.cab, l = Math.hypot(cx - x, cy - y) || 1, r = Math.hypot(hw, hh) + 4;
    Object.assign(p, { state: 'work', x: cx + ((cx - x) / l) * r, y: cy + ((cy - y) / l) * r, up: dead ? 0 : 24 });
  }
  world.events.emit('siren', { x, y, t: W.siren });
  scatter(world, { x, y });
}

/** What is at the core. */
function watchCore(world, works) {
  for (const s of world.structures) {
    if (s.hp > 0 && s.hp < (s.was ?? s.hp) - 0.5 && world.time > works.nextHit) {
      works.nextHit = world.time + W.hitEvery;
      world.events.emit('plantHit', { name: s.name, x: s.x, y: s.y });
    }
    s.was = s.hp;
  }
}

/** With so much of the core gone the plant stands still, whatever is left of it. */
function countCore(world, works) {
  const { structures: core } = world, gone = core.filter((s) => s.hp <= 0).length;
  if (gone <= works.lost) return;
  works.lost = gone;
  const s = core.findLast((c) => c.hp <= 0);
  world.events.emit('coreLost', { name: s.name, x: s.x, y: s.y, left: Math.max(0, W.lost - gone) });
  const plant = core.find((c) => c.kind === 'generator');
  if (gone < W.lost || plant.hp <= 0) return;
  plant.hp = 0;
  works.lost++;
  world.events.emit('structureDown', { x: plant.x, y: plant.y, kind: plant.kind, name: plant.name });
}

const load = new Float32Array(W.ring.pieces); // who presses on each piece, by weight

/** Nobody is pushed through a piece that stands, and all who press on it from outside wear it. */
function holdWall(world, { pieces }, dt) {
  const { ring } = world.map.anchors.works, each = (Math.PI * 2) / pieces.length, P = W.press, at = (a) => ((Math.round((a + Math.PI / 2) / each) % pieces.length) + pieces.length) % pieces.length;
  load.fill(0);
  holdOut(world, { ...ring, thick: W.ring.hh }, (a) => pieces[at(a)].o.dead, { reach: P.reach, visit: (a, mass) => { load[at(a)] += Math.min(P.most, mass); } });
  pieces.forEach(({ o }, i) => { if (load[i] && !o.dead) hitObstacle(world, o, load[i] * (1 + load[i] / P.pack) * P.push * dt, 'press', o.x, o.y, 'raw'); });
}

export function updateWorks(world, dt) {
  const { works } = world;
  holdWall(world, works, dt);
  for (const s of world.structures) if (s.hp > 0) tend(world, s, dt);
  watchWall(world, works, dt);
  if (world.ward.broken && !works.stopped) giveUp(world, works);
  if (!works.stopped && world.ward.within) warnPeople(world, world.ward.within);
  if (!works.stopped && !works.done) build(world, works, dt);
  else for (const d of works.dozers) { d.v = 0; clearOf(world, d); }
  watchCore(world, works);
  countCore(world, works);
  if (!works.told && world.time >= W.toldAt) {
    works.told = true;
    world.events.emit('complexStart', {});
  }
}

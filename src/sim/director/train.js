// The evacuation trains of a night at a station (TRAIN, map.anchors.rails): to each line of it one after another, in empty from the city in the south, at the platform while people get in
// (exodus.js), and back full, over whatever stands on the line. They have a hull that a few hits go through. One that is lost burns where it is, with everybody in it, and its line is shut
// for the rest of the night. When the station falls those that are there still leave, and no other comes.
// world.trains: [{kind 'train', name, line (0..), x, nose (y where its nose stops), y (its middle now), off (how far south of its place it is), half, rot, radius (a long target: core/gate.js),
//   hp, maxHp, speed, n (which one on its line, from 1), aboard, stood (s it has been standing), state: away | in | stand | out | wreck}].
// Events: trainIn, trainOut {n, line, x, y, aboard}, trainHit {x, y, line, left (0..1)} at each of TRAIN.warnAt, trainDown {x, y, line, aboard, open (lines left)}.
import { TRAIN as T, ENEMIES, STRUCTURES } from '../../config/index.js';
import { clamp } from '../../core/math.js';
import { damageEnemy, explode } from '../combat.js';
import { countLost } from '../people.js';
import { hitResidents } from '../residents.js';
import { nowWarned } from './care.js';
import { departed } from './exodus.js';

const LONG = (T.cars + 2) * T.car, CYCLE = T.run + T.stand + T.run + T.away;

export function setupTrains(world) {
  world.trains = (world.map.anchors.rails ?? []).map(({ x, y }, line) => ({ kind: 'train', name: STRUCTURES.train.name, line, x, nose: y, y: y + T.far + LONG / 2, off: T.far, half: LONG / 2, rot: Math.PI / 2,
    radius: T.half, hp: T.hp, maxHp: T.hp, calm: 99, warned: 0, speed: 0, n: 0, aboard: 0, stood: 0, state: 'away' }));
}

/** Lines on which trains still run. */
const openLines = (world) => world.trains.reduce((n, t) => n + (t.state !== 'wreck' ? 1 : 0), 0);

/** Where the timetable has it u s after it was due to show itself. */
function timetable(u) {
  if (u < T.run) return { state: 'in', off: T.far * (1 - u / T.run) ** 2, speed: (2 * T.far * (1 - u / T.run)) / T.run, stood: 0 };
  const stood = u - T.run, left = stood - T.stand;
  if (left < 0) return { state: 'stand', off: 0, speed: 0, stood };
  if (left < T.run) return { state: 'out', off: T.far * (left / T.run) ** 2, speed: (2 * T.far * left) / T.run ** 2, stood: T.stand };
  return { state: 'away', off: T.far, speed: 0, stood: 0 };
}

/** Out of its way to the side it is nearest to, if the body with radius r is in it. */
function aside(t, body, r) {
  const dx = body.x - t.x, wide = T.half + r;
  if (Math.abs(dx) >= wide || Math.abs(body.y - t.y) > t.half + r) return false;
  body.x = t.x + (dx < 0 ? -wide : wide);
  return true;
}

function runOver(world, t) {
  const fast = clamp(t.speed / 200, 0, 1);
  for (const e of world.enemies) {
    const { flying, strides, radius } = ENEMIES[e.type];
    if (e.dead || flying || strides || e.z > T.height || !aside(t, e, radius) || !fast) continue;
    const dir = Math.sign(e.x - t.x);
    damageEnemy(world, e, T.crush * fast, dir * 0.7, t.state === 'in' ? -0.7 : 0.7, T.knock * fast, 'env');
  }
  for (const a of world.allies) if (!a.dead) aside(t, a, 14);
  const { player: p } = world;
  if ((p.z ?? 0) < T.height && !p.slip && aside(t, p, p.radius)) p.vx += Math.sign(p.x - t.x) * T.shove * fast;
}

/** It goes up where it is: nobody in it lives, nor many beside it. */
function lose(world, t) {
  const { aboard } = t;
  Object.assign(t, { state: 'wreck', speed: 0, aboard: 0, hp: 0 });
  countLost(world, false, aboard);
  if (world.residents) world.residents.dead += aboard;
  for (let y = t.y - t.half + T.car; y < t.y + t.half; y += T.car * 1.5) {
    hitResidents(world, t.x, y, T.lost, 'blast');
    explode(world, t.x, y, T.lost, 0, { source: 'chain' });
  }
  world.events.emit('trainDown', { x: t.x, y: t.y, line: t.line, aboard, open: openLines(world) });
}

function warn(world, t) {
  const left = t.hp / t.maxHp;
  if (nowWarned(t, left, T.warnAt)) world.events.emit('trainHit', { x: t.x, y: t.y, line: t.line, left });
}

function updateTrain(world, t, running) {
  if (t.state === 'wreck') return void runOver(world, t);
  if (world.dawn && (t.state === 'stand' || t.state === 'away')) return; // the last ones stay there until everybody is in
  const u = world.time - T.first - t.line * T.stagger, k = Math.floor(u / CYCLE), { state } = t;
  if (k < 0 || (state === 'away' && !running)) return;
  const now = timetable(u - k * CYCLE);
  if (state === 'away' && now.state === 'out') return; // it opens again in the middle of a turn: the next one
  Object.assign(t, now, { y: t.nose + now.off + t.half, n: k + 1 });
  if (t.state !== state) {
    const at = { n: t.n, line: t.line, x: t.x, y: t.nose, aboard: t.aboard };
    if (t.state === 'in' || state === 'away') {
      Object.assign(t, { hp: t.maxHp, warned: 0, aboard: 0 });
      if (t.state === 'in') world.events.emit('trainIn', at);
    }
    if (t.state === 'out') {
      departed(world, t.aboard);
      world.events.emit('trainOut', at);
    }
  }
  if (t.state === 'away') return;
  if (t.hp <= 0) return void lose(world, t);
  warn(world, t);
  runOver(world, t);
}

/** running: whether another train still comes. */
export function updateTrains(world, dt, running) {
  for (const t of world.trains) {
    t.calm += dt;
    updateTrain(world, t, running);
  }
}

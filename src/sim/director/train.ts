import type { World } from '../types.ts';
import type { Train } from './types.ts';
// The evacuation trains of a night at a station (TRAIN, map.anchors.rails): to each line of it one after another, in empty from the city in the south, at the platform while people get in
// (exodus.ts), and back full, over whatever stands on the line. They have a hull that a few hits go through. One that is lost burns where it is, with everybody in it, and its line is shut
// for the rest of the night. When the station falls those that are there still leave, and no other comes.
// world.trains: [{kind 'train', name, line (0..), x, nose (y where its nose stops), y (its middle now), off (how far south of its place it is), half, rot, radius (a long target: core/world/gate.ts),
//   hp, maxHp, speed, n (which one on its line, from 1), aboard, stood (s it has been standing), state: away | in | stand | out | wreck}].
// Events: trainIn, trainOut {n, line, x, y, aboard}, trainHit {x, y, line, left (0..1)} at each of TRAIN.warnAt, trainDown {x, y, line, aboard, open (lines left)}.
import { TRAIN, EXODUS, ENEMIES, STRUCTURES } from '../../config/index.ts';
import { clamp } from '../../core/math.ts';
import { damageEnemy, explode } from '../combat.ts';
import { countLost } from '../people.ts';
import { hitResidents } from '../residents.ts';
import { nowWarned } from './care.ts';
import { departed } from './exodus.ts';

const LONG = (TRAIN.cars + 2) * TRAIN.car, CYCLE = TRAIN.run + TRAIN.stand + TRAIN.run + TRAIN.away;

export function setupTrains(world: World) {
  world.trains = (world.map.anchors.rails ?? []).map(({ x: positionX, y: positionY }, line) => ({ kind: 'train', name: STRUCTURES.train.name, line, x: positionX, nose: positionY, y: positionY + TRAIN.far + LONG / 2, off: TRAIN.far, half: LONG / 2, rot: Math.PI / 2,
    radius: TRAIN.half, hp: TRAIN.hp, maxHp: TRAIN.hp, calm: 99, warned: 0, speed: 0, n: 0, aboard: 0, called: 0, early: 0, stood: 0, state: 'away' }));
}

/** Lines on which trains still run. */
const openLines = (world: World) => world.trains.reduce((count, train) => count + (train.state !== 'wreck' ? 1 : 0), 0);

/** Where the timetable has it u s after it was due to show itself. */
function timetable(progress: number) {
  if (progress < TRAIN.run) return { state: 'in', off: TRAIN.far * (1 - progress / TRAIN.run) ** 2, speed: (2 * TRAIN.far * (1 - progress / TRAIN.run)) / TRAIN.run, stood: 0 };
  const stood = progress - TRAIN.run, left = stood - TRAIN.stand;
  if (left < 0) return { state: 'stand', off: 0, speed: 0, stood };
  if (left < TRAIN.run) return { state: 'out', off: TRAIN.far * (left / TRAIN.run) ** 2, speed: (2 * TRAIN.far * left) / TRAIN.run ** 2, stood: TRAIN.stand };
  return { state: 'away', off: TRAIN.far, speed: 0, stood: 0 };
}

/** Out of its way to the side it is nearest to, if the body with radius r is in it. */
function aside(train: Train, body: { x: number; y: number }, bodyRadius: number) {
  const dx = body.x - train.x, wide = TRAIN.half + bodyRadius;
  if (Math.abs(dx) >= wide || Math.abs(body.y - train.y) > train.half + bodyRadius) return false;
  body.x = train.x + (dx < 0 ? -wide : wide);
  return true;
}

function runOver(world: World, train: Train) {
  const fast = clamp(train.speed / 200, 0, 1);
  for (const enemy of world.enemies) {
    const { flying, strides, radius } = ENEMIES[enemy.type];
    if (enemy.dead || flying || strides || enemy.z > TRAIN.height || !aside(train, enemy, radius) || !fast) continue;
    const dir = Math.sign(enemy.x - train.x);
    damageEnemy(world, enemy, TRAIN.crush * fast, dir * 0.7, train.state === 'in' ? -0.7 : 0.7, TRAIN.knock * fast, 'env');
  }
  for (const ally of world.allies) if (!ally.dead) aside(train, ally, 14);
  const { player: player } = world;
  if ((player.z ?? 0) < TRAIN.height && !player.slip && aside(train, player, player.radius)) player.vx += Math.sign(player.x - train.x) * TRAIN.shove * fast;
}

/** It goes up where it is: nobody in it lives, nor many beside it. */
function lose(world: World, train: Train) {
  const { aboard } = train;
  // Departure was already credited if the train is hit on its way out.
  if (train.state === 'out' && world.exodus) {
    world.exodus.gone -= aboard;
    world.exodus.tonight -= aboard;
  }
  Object.assign(train, { state: 'wreck', speed: 0, aboard: 0, hp: 0 });
  countLost(world, false, aboard);
  if (world.residents) world.residents.dead += aboard;
  for (let positionY = train.y - train.half + TRAIN.car; positionY < train.y + train.half; positionY += TRAIN.car * 1.5) {
    hitResidents(world, train.x, positionY, TRAIN.lost, 'blast');
    explode(world, train.x, positionY, TRAIN.lost, 0, { source: 'chain' });
  }
  world.events.emit('trainDown', { x: train.x, y: train.y, line: train.line, aboard, open: openLines(world) });
}

function warn(world: World, train: Train) {
  const left = train.hp / train.maxHp;
  if (nowWarned(train, left, TRAIN.warnAt)) world.events.emit('trainHit', { x: train.x, y: train.y, line: train.line, left });
}

function updateTrain(world: World, train: Train, running: boolean) {
  if (train.state === 'wreck') return void runOver(world, train);
  if (world.dawn && (train.state === 'stand' || train.state === 'away')) return; // the last ones stay there until everybody is in
  const progress = world.time - TRAIN.first - train.line * TRAIN.stagger, slot = Math.floor(progress / CYCLE), { state } = train;
  if (slot < 0 || (state === 'away' && !running)) return;
  // Close up a full train without advancing the next arrival on this line.
  if (train.n !== slot + 1) train.early = 0;
  if (state === 'stand' && train.aboard >= TRAIN.seats && !train.early) {
    train.early = Math.max(0, TRAIN.stand - train.stood - EXODUS.boarding.close);
  }
  const now = timetable(progress - slot * CYCLE + train.early);
  if (state === 'away' && now.state === 'out') return; // it opens again in the middle of a turn: the next one
  Object.assign(train, now, { y: train.nose + now.off + train.half, n: slot + 1 });
  if (train.state !== state) {
    const at = { n: train.n, line: train.line, x: train.x, y: train.nose, aboard: train.aboard };
    if (train.state === 'in' || state === 'away') {
      Object.assign(train, { hp: train.maxHp, warned: 0, aboard: 0 });
      if (train.state === 'in') world.events.emit('trainIn', at);
    }
    if (train.state === 'out') {
      train.called = 0;
      departed(world, train.aboard);
      world.events.emit('trainOut', at);
    }
  }
  if (train.state === 'away') return;
  if (train.hp <= 0) return void lose(world, train);
  warn(world, train);
  runOver(world, train);
}

/** running: whether another train still comes. */
export function updateTrains(world: World, deltaTime: number, running: boolean) {
  const needed = running && (!world.exodus || world.exodus.hall > 0);
  for (const train of world.trains) {
    train.calm += deltaTime;
    updateTrain(world, train, needed);
  }
}

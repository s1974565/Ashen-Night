import type { Point } from '../../core/math.ts';
import type { Circle } from '../terrain.ts';
import type { Enemy, Pair, World } from '../types.ts';
import type { RestingMachine, Side } from './types.ts';
// Side objectives (world.sides, SIDES): optional jobs that open on the map while the player fights. Stand in the circle to get
// one done; it pays in kind.
import { ENEMIES, PLAYER, POSITIONS, SIDES, SIDE_RULES } from '../../config/index.ts';
import { dist2, norm, TAU } from '../../core/math.ts';
import { extents, polylineDist } from '../../core/geom.ts';
import { T } from '../../text/index.ts';
import { scaledForce } from '../../core/battle/heads.ts';
import { spawnAlly } from '../allies.ts';
import { launchStrike } from '../calls.ts';
import { isRoofed } from '../clearsky.ts';
import { handful, spawnEnemy } from '../enemies.ts';
import { gainReinforcement } from '../perks.ts';
import { earn } from '../salvage.ts';
import { shieldOver } from '../shields.ts';
import { findSpot } from '../spawn.ts';
import { strengthOf } from '../squad/room.ts';
import { overlapsObstacle, waterAt } from '../terrain.ts';
import { restingMachine, standFirm, wakePosition } from './positions.ts';

/** Leave room for the mech between parked units and keep the player's approach to the circle open. */
function parkSquad(world: World, side: Circle, types: string[], ring: number) {
  const { map, player } = world, { room, step, most } = POSITIONS.parked;
  const crew: RestingMachine[] = [];
  const [dx, dy] = norm(player.x - side.x, player.y - side.y);
  const clearance = PLAYER.mech.radius + room;
  for (let r = side.r + ring; r <= side.r + most; r += step) {
    const slots = Math.ceil(TAU * r / step);
    for (let i = 0; i < slots; i++) {
      const face = TAU * i / slots, x = side.x + r * Math.cos(face), y = side.y + r * Math.sin(face);
      if (Math.abs((x - side.x) * dy - (y - side.y) * dx) < POSITIONS.screen.lane) continue;
      if (!world.inArena(x, y, -clearance) || crew.some(a => dist2(x, y, a.x, a.y) < (2 * clearance) ** 2)) continue;
      if (overlapsObstacle(map, x, y, room) || waterAt(map, x, y) !== null || shieldOver(world, x, y)) continue;
      if (map.roads.some(road => polylineDist(road.pts, x, y) < road.half + room) || isRoofed(map, x, y, room)) continue;
      if (world.enemies.some(e => !e.dead && dist2(x, y, e.x, e.y) < (room + ENEMIES[e.type].radius) ** 2)) continue;
      if (world.allies.some(a => !a.dead && dist2(x, y, a.x, a.y) < (room + a.radius) ** 2)) continue;
      crew.push(restingMachine(world, types[crew.length], x, y, face));
      if (crew.length === types.length) return crew;
    }
  }
  return crew;
}

/** What finishing a job gives, by reward.kind. Returns the reward as it turned out when that is not what was promised. */
const PAY = {
  squad(world: World, side: Side, reward: Side['reward']) {
    const crew = side.crew!;
    let joined = 0;
    for (const { type, x, y, face, id } of crew) {
      if (spawnAlly(world, type, x, y, { mode: 'follow', woken: true, face, restingId: id })) joined++;
    }
    if (joined === reward.amount) return reward;
    gainReinforcement(world);
    return { ...reward, amount: joined, name: joined ? reward.some!.replace('{n}', String(joined)) : reward.none! };
  },
  strike(world: World, side: Side, reward: Side['reward']) {
    const cds = world.call.cooldowns;
    for (const id in cds) cds[id] *= 1 - reward.cut!;
    const spot = strikeSpot(world, side, strikeSpan(world.arsenal[reward.strike!]) + SIDE_RULES.strikeMargin);
    if (!spot) return { ...reward, name: reward.none! };
    launchStrike(world, reward.strike!, ...spot);
  },
  salvage(world: World, side: Side, reward: Side['reward']) {
    if (world.endless) return { ...reward, amount: 0, name: T.hud.events.points(SIDES[side.kind].score) }; // parts are of no use there: the job's points are its reward
    if (world.replay) return { ...reward, amount: 0, name: '' }; // nor there, and it has no points either
    earn(world, 'sides', reward.amount!);
  },
  reinforce(world: World, side: Side, reward: Side['reward']) { gainReinforcement(world, reward.amount!); },
  position(world: World, side: Side) { wakePosition(world, side.kind); },
};

/** How far from its middle a strike still hurts. */
const strikeSpan = ({ spread = 0, radius = 0, splash = 0 }: {spread?:number, radius?:number, splash?:number}) => spread + radius + splash;

/** On the machine nearest the site that is `safe` away from the player; if all are closer, that far out toward the nearest. Null: nobody in reach. */
function strikeSpot(world: World, side: Side, safe: number): Pair | null {
  const player = world.player, reach = SIDE_RULES.strikeReach ** 2, from = (point: Point) => (otherPoint: Point) => dist2(otherPoint.x, otherPoint.y, point.x, point.y);
  const toSite = from(side), toPlayer = from(player), nearest = (list: Enemy[]) => list.reduce((enemy, otherEnemy) => (toSite(otherEnemy) < toSite(enemy) ? otherEnemy : enemy));
  const near = world.enemies.filter((enemy) => !enemy.dead && toSite(enemy) < reach), clear = near.filter((enemy) => toPlayer(enemy) >= safe * safe);
  if (clear.length) { const { x: positionX, y: positionY } = nearest(clear); return [positionX, positionY]; }
  if (!near.length) return null;
  const out = (positionX: number, positionY: number): Pair => { const [ux, uy] = norm(positionX - player.x, positionY - player.y); return [player.x + ux * safe, player.y + uy * safe]; };
  const { x: positionX, y: positionY } = nearest(near), spot = out(positionX, positionY);
  return world.inArena(...spot) ? spot : out(world.arena.w / 2, world.arena.h / 2);
}

/** A building where stalled machines were left, in the distance band from the player; null if none fits. */
function sideBuilding(world: World) {
  const player = world.player, [lo, hi] = SIDE_RULES.dist;
  const picks = world.map.obstacles.filter((obstacle) => SIDE_RULES.buildings.includes(obstacle.kind) && world.inArena(obstacle.x, obstacle.y, -SIDE_RULES.edge) && !shieldOver(world, obstacle.x, obstacle.y)
    && dist2(obstacle.x, obstacle.y, player.x, player.y) > lo * lo && dist2(obstacle.x, obstacle.y, player.x, player.y) < hi * hi);
  return picks.length ? world.rng.pick(picks) : null;
}

/** Where a job goes and how wide its circle is: [x, y, r] or null. */
function sidePlace(world: World, def: typeof SIDES[string], kind: string) {
  if (def.near === 'position') { const pos = world.positions?.find((positionState) => positionState.kind === kind); return pos ? [pos.box.x, pos.box.y, def.r] : null; }
  const player = world.player, second = def.near === 'building' && sideBuilding(world);
  if (second) return [second.x, second.y, Math.max(...extents(second)) + def.r];
  const spot = findSpot(world, player.x, player.y, SIDE_RULES.dist, SIDE_RULES.clear, SIDE_RULES.edge, 24);
  return spot && !shieldOver(world, ...spot) ? [...spot, def.r] : null;
}

/** Open a side objective of `kind` (SIDES); returns it, or null when no place fits. Emits sideStart. */
export function startSide(world: World, kind: string) {
  const def = SIDES[kind], place = sidePlace(world, def, kind);
  if (!place) return null;
  const [x, y, r] = place, id = world.nextId++;
  for (const type in def.guard) {
    for (let index = handful(world, def.guard[type as keyof typeof def.guard]); index > 0; index--) {
      const spot = findSpot(world, x, y, SIDE_RULES.guardRing, 14, 20, 6);
      if (spot) spawnEnemy(world, type, ...spot);
    }
  }
  let crew: RestingMachine[] | undefined, reward = def.reward;
  if ('force' in reward) {
    // Size the squad once, when the player first sees it. Keep the promised count even if the site is cramped.
    const { force, ring, name, some } = reward;
    const types = Object.entries(scaledForce(force, world.swarm)).flatMap(([type, count]) => Array<string>(count).fill(type));
    crew = parkSquad(world, { x, y, r }, types, ring);
    const label = types.length === strengthOf(force) ? name : some.replace('{n}', String(types.length));
    reward = { ...reward, amount: types.length, name: label };
  }
  const side = { id, kind, name: def.name, x, y, r, state: 'active', progress: 0, t: def.limit, total: def.limit,
    reward, crew, holding: false, linger: SIDE_RULES.linger };
  world.sides.push(side);
  world.events.emit('sideStart', { id, kind, name: def.name, x, y, r, t: side.total, reward });
  return side;
}

/** Progress fills while the player stands in the circle, and keeps what it has when they leave. */
export function holdCircle(player: World['player'], circle: Pick<Side, 'x' | 'y' | 'r' | 'holding' | 'progress'>, deltaTime: number, duration: number) {
  circle.holding = player.mode !== 'dropping' && dist2(player.x, player.y, circle.x, circle.y) < circle.r * circle.r;
  if (!circle.holding) return;
  const progress = circle.progress + deltaTime / duration;
  circle.progress = progress >= 1 - 1e-9 ? 1 : progress;
}

function endSide(world: World, side: Side, state: string) {
  side.state = state;
  side.linger = SIDE_RULES.linger;
  const { id, kind, name, x: positionX, y: positionY, reward } = side;
  if (state === 'failed') {
    world.events.emit('sideFail', { id, kind, name, x: positionX, y: positionY });
    return;
  }
  world.stats.sides++;
  world.stats.sideScore += SIDES[kind].score;
  const given = PAY[reward.kind as keyof typeof PAY](world, side, reward) ?? reward;
  world.events.emit('sideDone', { id, kind, name, x: positionX, y: positionY, reward: given });
}

/** Campaign nights list their jobs (mission.sides); free play opens its own (director/endless.ts). */
export function openSides(world: World) {
  for (const sd of world.mission.sides) {
    if (sd.done || world.time < sd.t) continue;
    sd.done = true;
    startSide(world, sd.kind);
  }
}

export function updateSides(world: World, deltaTime: number) {
  for (const side of world.sides) {
    if (side.state !== 'active') { side.linger -= deltaTime; continue; }
    holdCircle(world.player, side, deltaTime, SIDE_RULES.hold);
    side.t -= deltaTime;
    if (side.progress >= 1) endSide(world, side, 'done');
    else if (side.total > 0 && side.t <= 0) endSide(world, side, 'failed');
    if (side.crew) {
      if (side.state === 'active') standFirm(world, side.crew);
      else side.crew = undefined;
    }
  }
  world.sides = world.sides.filter((side) => side.state === 'active' || side.linger > 0);
}

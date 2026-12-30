import type { Point } from '../../core/math.ts';
import type { Enemy, Pair, World } from '../types.ts';
import type { Side } from './types.ts';
// Side objectives (world.sides, SIDES): optional jobs that open on the map while the player fights. Stand in the circle to get
// one done; it pays in kind.
import { SIDES, SIDE_RULES } from '../../config/index.ts';
import { dist2, norm } from '../../core/math.ts';
import { extents } from '../../core/geom.ts';
import { T } from '../../text/index.ts';
import { scaledForce } from '../../core/battle/heads.ts';
import { joinSquad } from '../allies.ts';
import { launchStrike } from '../calls.ts';
import { handful, spawnEnemy } from '../enemies.ts';
import { gainReinforcement } from '../perks.ts';
import { earn } from '../salvage.ts';
import { shieldOver } from '../shields.ts';
import { findSpot } from '../spawn.ts';
import { wakePosition } from './positions.ts';

/** What finishing a job gives, by reward.kind. Returns the reward as it turned out when that is not what was promised. */
const PAY = {
  squad(world: World, side: Side, reward: Side['reward']) {
    let wanted = 0, joined = 0, ring = reward.ring!;
    for (const [type, count] of Object.entries(scaledForce(reward.force!, world.swarm))) { // each kind within the one before
      joined += joinSquad(world, type, count, side.x, side.y, ring, { woken: true });
      wanted += count;
      ring /= 2;
    }
    if (joined === wanted) return reward;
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
  const [positionX, positionY, radius] = place;
  const otherSpot = { id: world.nextId++, kind, name: def.name, x: positionX, y: positionY, r: radius, state: 'active', progress: 0, t: def.limit, total: def.limit,
    reward: def.reward, holding: false, linger: SIDE_RULES.linger };
  for (const type in def.guard) {
    for (let index = handful(world, def.guard[type as keyof typeof def.guard]); index > 0; index--) {
      const spot = findSpot(world, positionX, positionY, SIDE_RULES.guardRing, 14, 20, 6);
      if (spot) spawnEnemy(world, type, ...spot);
    }
  }
  world.sides.push(otherSpot);
  world.events.emit('sideStart', { id: otherSpot.id, kind, name: otherSpot.name, x: positionX, y: positionY, r: radius, t: otherSpot.total, reward: otherSpot.reward });
  return otherSpot;
}

/** Progress fills while the player stands in the circle, and keeps what it has when they leave. */
function hold(world: World, side: Side, deltaTime: number) {
  const player = world.player;
  side.holding = player.mode !== 'dropping' && dist2(player.x, player.y, side.x, side.y) < side.r * side.r;
  if (side.holding) side.progress = Math.min(1, side.progress + deltaTime / SIDE_RULES.hold);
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
    hold(world, side, deltaTime);
    side.t -= deltaTime;
    if (side.progress >= 1) endSide(world, side, 'done');
    else if (side.total > 0 && side.t <= 0) endSide(world, side, 'failed');
  }
  world.sides = world.sides.filter((side) => side.state === 'active' || side.linger > 0);
}

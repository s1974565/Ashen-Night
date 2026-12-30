import type { Point } from '../../../core/math.ts';
import type { World } from '../../types.ts';
import type { Obstacle } from '../../terrain.ts';
import type { Block, Convoy, Road, Wave } from '../types.ts';
// What shuts the convoy's road (CONVOY.blocks): heaps that lie across it from the beginning, each among its wrecks. They break in any order; the column stops short of the first that is left.
import { CONVOY } from '../../../config/index.ts';
import { launchStrike, quicken } from '../../calls.ts';
import { explode, wreckObstacle } from '../../combat.ts';
import { callOff } from '../../crowd.ts';
import { spawnEnemy } from '../../enemies.ts';
import { gainReinforcement } from '../../perks.ts';
import { damageObstacle } from '../../terrain.ts';
import { squadNow, strengthOf } from '../../squad/room.ts';
import { nearestOn } from './road.ts';

/** The blocks of the road, heap by heap, and what lies around each. */
export function layBlocks(world: World, road: Road) {
  const spots = world.map.anchors.road!.blocks;
  return CONVOY.blocks.map(({ name, tough }, index) => {
    const heaps: Block['heaps'] = [], wrecks: Block['wrecks'] = [];
    spots.forEach(({ x: positionX, y: positionY, dx, dy, block }, otherIndex) => {
      if (block !== index) return;
      const heap = spawnEnemy(world, 'heap', positionX, positionY);
      Object.assign(heap, { x: positionX, y: positionY, facing: Math.atan2(dy, dx), s: nearestOn(road, positionX, positionY) }); // it lies among its wrecks, not beside them
      heap.hp = heap.maxHp *= tough;
      heaps.push(heap as Block['heaps'][number]);
      wrecks.push(world.map.obstacles.filter((obstacle) => obstacle.block === otherIndex));
    });
    return { name, index, heaps, wrecks, at: heaps[0].s, state: 'shut', relieved: false };
  });
}

const standing = (block: Block) => block.heaps.filter((enemy) => !enemy.dead);

/** How far along the road the first carrier may go: short of the first heap that lies on it. */
export function roadFree(world: World) {
  const { blocks, index } = world.convoy!;
  const heap = blocks[index] && standing(blocks[index])[0];
  return heap ? heap.s - CONVOY.halt : Infinity;
}

/** A heap or a carrier that goes up takes the swarm around it along; it does our side no harm. */
export function blast(world: World, positionX: number, positionY: number, source: string) {
  const { radius, damage, ...more } = CONVOY.burst;
  explode(world, positionX, positionY, radius, damage, { ...more, source, owner: 'strike' });
}

/** A heap that has fallen goes up with everything that lay around it: the road is seen to be open. */
function burst(world: World, { x: positionX, y: positionY }: Point, wrecks: Obstacle[]) {
  for (const obstacle of wrecks.splice(0)) if (damageObstacle(world.map, obstacle, obstacle.hp, { source: 'raw', x: positionX, y: positionY, by: 'env' })) wreckObstacle(world, obstacle, 'env');
  blast(world, positionX, positionY, 'heap');
}

/** Help comes down beside the column, once for every block. */
function relieve(world: World, convoy: Convoy, block: Block) {
  if (block.relieved) return;
  block.relieved = true;
  const { force, pods } = squadNow(world, CONVOY.help[block.index]), { x: positionX, y: positionY, hx, hy } = convoy.mid!;
  launchStrike(world, 'squad', positionX, positionY, hx, hy, { force, pods, mode: 'escort' });
  world.events.emit('allyDrop', { x: positionX, y: positionY, n: strengthOf(force) });
}

/** The column stops before a block, and the flood sets in. */
function halt(world: World, convoy: Convoy, block: Block) {
  Object.assign(convoy, { phase: 'halt', t: 0, sent: 0, assaultT: 0, bigT: ((CONVOY.stages[convoy.leg] as { halt: Wave }).halt.big?.every ?? 0) / 2 });
  relieve(world, convoy, block);
  const [{ x: positionX, y: positionY }] = standing(block);
  world.events.emit('convoyHalt', { index: block.index, name: block.name, x: positionX, y: positionY });
}

/** Nothing of the block lies on the road any more; if the column stood before it the engines pull. What had not come at it by then comes on the road. */
function open(world: World, convoy: Convoy, block: Block) {
  const halted = convoy.phase === 'halt' && block.index === convoy.index;
  block.state = 'open';
  convoy.index = convoy.blocks.findIndex((block) => block.state === 'shut');
  if (convoy.index < 0) convoy.index = convoy.blocks.length;
  const { waves, assault } = (CONVOY.stages[block.index] as { halt: Wave }).halt, came = halted ? convoy.sent - (world.assault?.phase === 'warn' ? 1 : 0) : 0;
  for (let count = came; count < waves!; count++) convoy.owed.push(assault!);
  if (halted) {
    Object.assign(convoy, { phase: 'drive', t: 0, lull: CONVOY.lull, assaultT: 0, bigT: 0 });
    world.assault = null;
    callOff(world);
  }
  relieve(world, convoy, block);
  const left = convoy.blocks.filter((block) => block.state === 'shut').length;
  quicken(world, CONVOY.reward.cooldownCut);
  gainReinforcement(world, CONVOY.reward.reinforce);
  world.events.emit('convoyGo', { index: block.index, name: block.name, left, halted, x: block.heaps[0].x, y: block.heaps[0].y });
}

/** What has fallen of the blocks since the last step, which one the column comes to next, and whether it has to stop for it. */
export function tendBlocks(world: World, convoy: Convoy) {
  for (const block of convoy.blocks) {
    if (block.state === 'open') continue;
    block.heaps.forEach((enemy, index) => {
      if (!enemy.dead || !block.wrecks[index]) return;
      burst(world, enemy, block.wrecks[index]);
      block.wrecks[index] = null;
      world.events.emit('heapDown', { index: block.index, left: standing(block).length, x: enemy.x, y: enemy.y });
    });
    if (!standing(block).length) open(world, convoy, block);
  }
  const next = convoy.blocks[convoy.index], passed = convoy.blocks.findIndex((block) => block.state === 'shut' || block.at - convoy.lead > CONVOY.halt + CONVOY.near);
  convoy.leg = Math.max(convoy.leg, passed < 0 ? convoy.blocks.length : passed);
  if (next && convoy.phase === 'drive' && roadFree(world) - convoy.lead < CONVOY.near) halt(world, convoy, next);
}

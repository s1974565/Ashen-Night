// What shuts the convoy's road (CONVOY.blocks): heaps that lie across it from the beginning, each among its wrecks. They break in any order; the column stops short of the first that is left.
import { CONVOY } from '../../../config/index.js';
import { launchStrike, quicken } from '../../calls.js';
import { explode, wreckObstacle } from '../../combat.js';
import { callOff } from '../../crowd.js';
import { spawnEnemy } from '../../enemies.js';
import { gainReinforcement } from '../../perks.js';
import { damageObstacle } from '../../terrain.js';
import { squadNow, strengthOf } from '../../squad/room.js';
import { nearestOn } from './road.js';

const C = CONVOY;

/** The blocks of the road, heap by heap, and what lies around each. */
export function layBlocks(world, road) {
  const spots = world.map.anchors.road.blocks;
  return C.blocks.map(({ name, tough }, index) => {
    const heaps = [], wrecks = [];
    spots.forEach(({ x, y, dx, dy, block }, k) => {
      if (block !== index) return;
      const heap = spawnEnemy(world, 'heap', x, y);
      Object.assign(heap, { x, y, facing: Math.atan2(dy, dx), s: nearestOn(road, x, y) }); // it lies among its wrecks, not beside them
      heap.hp = heap.maxHp *= tough;
      heaps.push(heap);
      wrecks.push(world.map.obstacles.filter((o) => o.block === k));
    });
    return { name, index, heaps, wrecks, at: heaps[0].s, state: 'shut', relieved: false };
  });
}

const standing = (block) => block.heaps.filter((e) => !e.dead);

/** How far along the road the first carrier may go: short of the first heap that lies on it. */
export function roadFree({ convoy: { blocks, index } }) {
  const heap = blocks[index] && standing(blocks[index])[0];
  return heap ? heap.s - C.halt : Infinity;
}

/** A heap or a carrier that goes up takes the swarm around it along; it does our side no harm. */
export function blast(world, x, y, source) {
  const { radius, damage, ...more } = C.burst;
  explode(world, x, y, radius, damage, { ...more, source, owner: 'strike' });
}

/** A heap that has fallen goes up with everything that lay around it: the road is seen to be open. */
function burst(world, { x, y }, wrecks) {
  for (const o of wrecks.splice(0)) if (damageObstacle(world.map, o, o.hp, { source: 'raw', x, y, by: 'env' })) wreckObstacle(world, o, 'env');
  blast(world, x, y, 'heap');
}

/** Help comes down beside the column, once for every block. */
function relieve(world, c, block) {
  if (block.relieved) return;
  block.relieved = true;
  const { force, pods } = squadNow(world, C.help[block.index]), { x, y, hx, hy } = c.mid;
  launchStrike(world, 'squad', x, y, hx, hy, { force, pods, mode: 'escort' });
  world.events.emit('allyDrop', { x, y, n: strengthOf(force) });
}

/** The column stops before a block, and the flood sets in. */
function halt(world, c, block) {
  Object.assign(c, { phase: 'halt', t: 0, sent: 0, assaultT: 0, bigT: (C.stages[c.leg].halt.big?.every ?? 0) / 2 });
  relieve(world, c, block);
  const [{ x, y }] = standing(block);
  world.events.emit('convoyHalt', { index: block.index, name: block.name, x, y });
}

/** Nothing of the block lies on the road any more; if the column stood before it the engines pull. What had not come at it by then comes on the road. */
function open(world, c, block) {
  const halted = c.phase === 'halt' && block.index === c.index;
  block.state = 'open';
  c.index = c.blocks.findIndex((b) => b.state === 'shut');
  if (c.index < 0) c.index = c.blocks.length;
  const { waves, assault } = C.stages[block.index].halt, came = halted ? c.sent - (world.assault?.phase === 'warn' ? 1 : 0) : 0;
  for (let n = came; n < waves; n++) c.owed.push(assault);
  if (halted) {
    Object.assign(c, { phase: 'drive', t: 0, lull: C.lull, assaultT: 0, bigT: 0 });
    world.assault = null;
    callOff(world);
  }
  relieve(world, c, block);
  const left = c.blocks.filter((b) => b.state === 'shut').length;
  quicken(world, C.reward.cooldownCut);
  gainReinforcement(world, C.reward.reinforce);
  world.events.emit('convoyGo', { index: block.index, name: block.name, left, halted, x: block.heaps[0].x, y: block.heaps[0].y });
}

/** What has fallen of the blocks since the last step, which one the column comes to next, and whether it has to stop for it. */
export function tendBlocks(world, c) {
  for (const block of c.blocks) {
    if (block.state === 'open') continue;
    block.heaps.forEach((e, k) => {
      if (!e.dead || !block.wrecks[k]) return;
      burst(world, e, block.wrecks[k]);
      block.wrecks[k] = null;
      world.events.emit('heapDown', { index: block.index, left: standing(block).length, x: e.x, y: e.y });
    });
    if (!standing(block).length) open(world, c, block);
  }
  const next = c.blocks[c.index], passed = c.blocks.findIndex((b) => b.state === 'shut' || b.at - c.lead > C.halt + C.near);
  c.leg = Math.max(c.leg, passed < 0 ? c.blocks.length : passed);
  if (next && c.phase === 'drive' && roadFree(world) - c.lead < C.near) halt(world, c, next);
}

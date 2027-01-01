import type { Pair, Mix, SpawnOptions, Queue, World, MusterOptions, Muster } from './types.ts';
// Many machines at once: spawning them within the budget, all together or over a moment, and how many a night asks for.
import { ENEMIES, ENEMY_AI, HIVES } from '../config/index.ts';
import { roomLeft, spawnEnemy, worthNow } from './enemies.ts';
import { addRemaining, drawKind } from './kinds.ts';
export { crowding } from './kinds.ts';

const HEAVIEST_FIRST = Object.keys(ENEMIES).sort((first, second) => ENEMIES[second].mass - ENEMIES[first].mass);

/** Who has set off and finds no room on the field (world.queue): {n, kinds {type: [{place, opts}], the first one first}}. */
export const createQueue = (): Queue => ({ n: 0, reserve: 0, kinds: {} });

/** `n` machines drawn from the weights in `mix` come out at place(i) -> [x, y]; whoever finds no room on the field waits in the queue for it. */
export function spawnCrowd(world: World, count: number, mix: Mix, place: (index: number) => Pair, opts?: SpawnOptions, start = 0) {
  for (let index = start; index < start + count; index++) {
    if (roomLeft(world) > 0) {
      const [worldX, worldY] = place(index);
      spawnEnemy(world, drawKind(world, mix), worldX, worldY, opts);
    } else {
      (world.queue.kinds[drawKind(world, mix)] ??= []).push({ place: () => place(index), opts: { worth: worthNow(world), ...opts } });
      world.queue.n++;
    }
  }
}

/**
 * Those in the queue come out where they were meant to, as soon as others have fallen: the heavy ones first, no more than ENEMY_AI.queued in one step. What a nest that has
 * died since was to send does not come any more. The horde suspends this queue.
 */
function callQueued(world: World) {
  const queue = world.queue;
  if (!queue.n || world.horde) return;
  let room = Math.min(roomLeft(world), ENEMY_AI.queued);
  if (room && world.musters.some(group => group.opts.from && !group.opts.from.dead)) {
    queue.reserve += room * HIVES.share;
    const reserved = Math.floor(queue.reserve);
    queue.reserve -= reserved;
    room -= reserved;
  }
  for (const type of HEAVIEST_FIRST) {
    if (room <= 0) return;
    const line = queue.kinds[type];
    if (!line?.length) continue;
    const next = line.splice(0, room);
    queue.n -= next.length;
    for (const { place, opts } of next) {
      if (opts?.from?.dead) continue;
      spawnEnemy(world, type, ...place(), opts);
      room--;
    }
  }
}

/** Nobody who has not come out yet does: the night, or a part of it, is over. */
export function callOff(world: World, { keepNests = false } = {}) {
  if (keepNests) world.musters = world.musters.filter(group => group.opts.from && !group.opts.from.dead);
  else {
    for (const hive of world.hives) if (typeof hive.next !== 'number') hive.next = HIVES.period;
    world.musters.length = 0;
  }
  world.burrows.length = 0;
  world.queue = createQueue();
}

/** Keep overdue launches as counts per species. Already emitted bodies must not be charged twice. */
function combineWaiting(world: World, group: Muster) {
  const { from, grudge, worth } = group.opts;
  const index = world.musters.findIndex(other => other.t >= other.over && other.opts.from === from
    && other.opts.grudge === grudge && other.opts.worth === worth);
  if (index < 0) return;
  const [waiting] = world.musters.splice(index, 1);
  group.n += addRemaining(world, group.mix, waiting);
  group.t = group.over;
}

export function muster(world: World, { n: count, over, mix, place, opts, waits = false, most = Infinity, batch = 1 }: MusterOptions): Muster {
  const group = { n: count, sent: 0, t: 0, over, mix, place, opts: { worth: worthNow(world), ...opts }, waits, most, batch };
  if (opts?.from && waits) combineWaiting(world, group);
  world.musters.push(group);
  return group;
}

export function updateMusters(world: World, dt: number) {
  // Rotate priority among nests so a single saturated exit cannot monopolise the field.
  const pending = world.musters;
  const sharedHorde = world.convoy && world.horde ? world.assault?.crowd : null;
  if (pending.length > 1) pending.push(pending.shift()!);
  callQueued(world);
  world.musters = pending.filter(group => {
    const source = group.opts.from;
    if (source?.dead) return false;
    if (source && world.horde && !world.convoy) return true;
    group.t += dt;
    const due = Math.min(group.n, Math.ceil(group.n * group.t / group.over));
    let next = due - group.sent;
    if (group.waits) {
      // With nests competing for each vacancy, a full horde batch may never fit.
      const most = sharedHorde ? Math.min(group.most, sharedHorde.most) : group.most;
      const room = Math.max(0, Math.min(most - world.enemies.length, roomLeft(world)));
      const batch = sharedHorde && pending.length > 1 ? 1 : group.batch;
      next = group.t < group.over || room >= Math.min(batch, group.n - group.sent) ? Math.min(next, room) : 0;
    }
    if (next > 0) {
      spawnCrowd(world, next, group.mix, group.place, group.opts, group.sent);
      group.sent += next;
    }
    return group.t < group.over || (group.waits && group.sent < group.n);
  });
}

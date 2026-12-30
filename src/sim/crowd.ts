import type { Pair, Mix, SpawnOptions, Queue, World, MusterOptions, Muster } from './types.ts';
// Many machines at once: spawning them within the budget, all together or over a moment, and how many a night asks for.
import { ENEMIES, ENEMY_AI } from '../config/index.ts';
import { roomLeft, spawnEnemy, worthNow } from './enemies.ts';
import { drawKind, sharedOut } from './kinds.ts';

/** × every listed crowd of a `mix`: difficulty, story and the player's setting make the swarm bigger or smaller, and there are the fewer heads the more its machines cost (kinds.ts). */
export const crowding = (world: World, mix?: Mix) => world.diff.count * world.spawnMult * world.swarm * (mix ? sharedOut(world, mix).per : 1);

const HEAVIEST_FIRST = Object.keys(ENEMIES).sort((first, second) => ENEMIES[second].mass - ENEMIES[first].mass);

/** Who has set off and finds no room on the field (world.queue): {n, kinds {type: [{place, opts}], the first one first}}. */
export const createQueue = (): Queue => ({ n: 0, kinds: {} });

/** `n` machines drawn from the weights in `mix` come out at place(i) -> [x, y]; whoever finds no room on the field waits in the queue for it. */
export function spawnCrowd(world: World, count: number, mix: Mix, place: (index: number) => Pair, opts?: SpawnOptions) {
  for (let index = 0; index < count; index++) {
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
 * died since was to send does not come any more. The horde has the field to itself.
 */
function callQueued(world: World) {
  const queue = world.queue;
  let room = queue.n && !world.horde ? Math.min(roomLeft(world), ENEMY_AI.queued) : 0;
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
export function callOff(world: World) {
  world.musters.length = world.burrows.length = 0;
  world.queue = createQueue();
}

/**
 * Let `n` machines arrive over `over` s (world.musters); returns the muster, whose `n` may still grow. What the field has no room for goes into the queue. One that `waits`
 * (the horde) keeps its own count instead: no more than `most` are on the field, and after the first `over` s they come `batch` at a time. All are worth what they are now,
 * as many as they are by the player's setting of now.
 */
export function muster(world: World, { n: count, over, mix, place, opts, waits = false, most = Infinity, batch = 1 }: MusterOptions): Muster {
  const otherMuster = { n: count, sent: 0, t: 0, over, mix, place, opts: { worth: worthNow(world), ...opts }, waits, most, batch };
  world.musters.push(otherMuster);
  return otherMuster;
}

export function updateMusters(world: World, dt: number) {
  callQueued(world);
  world.musters = world.musters.filter((otherMuster) => {
    otherMuster.t += dt;
    let next = Math.min(otherMuster.n, Math.ceil((otherMuster.n * otherMuster.t) / otherMuster.over)) - otherMuster.sent;
    if (otherMuster.waits) {
      const room = Math.max(0, Math.min(otherMuster.most - world.enemies.length, roomLeft(world)));
      next = otherMuster.t < otherMuster.over || room >= Math.min(otherMuster.batch, otherMuster.n - otherMuster.sent) ? Math.min(next, room) : 0;
    }
    spawnCrowd(world, next, otherMuster.mix, otherMuster.place, otherMuster.opts);
    otherMuster.sent += next;
    return otherMuster.t < otherMuster.over || (otherMuster.waits && otherMuster.sent < otherMuster.n);
  });
}

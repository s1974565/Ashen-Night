// Many machines at once: spawning them within the budget, all together or over a moment, and how many a night asks for.
import { ENEMIES, ENEMY_AI } from '../config/index.js';
import { roomLeft, spawnEnemy, worthNow } from './enemies.js';
import { drawKind, sharedOut } from './kinds.js';

/** × every listed crowd of a `mix`: difficulty, story and the player's setting make the swarm bigger or smaller, and there are the fewer heads the more its machines cost (kinds.js). */
export const crowding = (world, mix) => world.diff.count * world.spawnMult * world.swarm * (mix ? sharedOut(world, mix).per : 1);

const HEAVIEST_FIRST = Object.keys(ENEMIES).sort((a, b) => ENEMIES[b].mass - ENEMIES[a].mass);

/** Who has set off and finds no room on the field (world.queue): {n, kinds {type: [{place, opts}], the first one first}}. */
export const createQueue = () => ({ n: 0, kinds: {} });

/** `n` machines drawn from the weights in `mix` come out at place(i) -> [x, y]; whoever finds no room on the field waits in the queue for it. */
export function spawnCrowd(world, n, mix, place, opts) {
  for (let i = 0; i < n; i++) {
    if (roomLeft(world) > 0) {
      const [x, y] = place(i);
      spawnEnemy(world, drawKind(world, mix), x, y, opts);
    } else {
      (world.queue.kinds[drawKind(world, mix)] ??= []).push({ place: () => place(i), opts: { worth: worthNow(world), ...opts } });
      world.queue.n++;
    }
  }
}

/**
 * Those in the queue come out where they were meant to, as soon as others have fallen: the heavy ones first, no more than ENEMY_AI.queued in one step. What a nest that has
 * died since was to send does not come any more. The horde has the field to itself.
 */
function callQueued(world) {
  const q = world.queue;
  let room = q.n && !world.horde ? Math.min(roomLeft(world), ENEMY_AI.queued) : 0;
  for (const type of HEAVIEST_FIRST) {
    if (room <= 0) return;
    const line = q.kinds[type];
    if (!line?.length) continue;
    const next = line.splice(0, room);
    q.n -= next.length;
    for (const { place, opts } of next) {
      if (opts?.from?.dead) continue;
      spawnEnemy(world, type, ...place(), opts);
      room--;
    }
  }
}

/** Nobody who has not come out yet does: the night, or a part of it, is over. */
export function callOff(world) {
  world.musters.length = world.burrows.length = 0;
  world.queue = createQueue();
}

/**
 * Let `n` machines arrive over `over` s (world.musters); returns the muster, whose `n` may still grow. What the field has no room for goes into the queue. One that `waits`
 * (the horde) keeps its own count instead: no more than `most` are on the field, and after the first `over` s they come `batch` at a time. All are worth what they are now,
 * as many as they are by the player's setting of now.
 */
export function muster(world, { n, over, mix, place, opts, waits = false, most = Infinity, batch = 1 }) {
  const m = { n, sent: 0, t: 0, over, mix, place, opts: { worth: worthNow(world), ...opts }, waits, most, batch };
  world.musters.push(m);
  return m;
}

export function updateMusters(world, dt) {
  callQueued(world);
  world.musters = world.musters.filter((m) => {
    m.t += dt;
    let next = Math.min(m.n, Math.ceil((m.n * m.t) / m.over)) - m.sent;
    if (m.waits) {
      const room = Math.max(0, Math.min(m.most - world.enemies.length, roomLeft(world)));
      next = m.t < m.over || room >= Math.min(m.batch, m.n - m.sent) ? Math.min(next, room) : 0;
    }
    spawnCrowd(world, next, m.mix, m.place, m.opts);
    m.sent += next;
    return m.t < m.over || (m.waits && m.sent < m.n);
  });
}

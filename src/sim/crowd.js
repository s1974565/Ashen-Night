// Many machines at once: spawning them within the budget, all together or over a moment, and how many a night asks for.
import { roomLeft, spawnEnemy } from './enemies.js';

/** × every listed crowd: difficulty, story and the player's setting make the swarm bigger or smaller. */
export const crowding = (world) => world.diff.count * world.spawnMult * world.swarm;

/** Spawn `n` machines drawn from the weights in `mix` at place(i) -> [x, y], as far as the field has room; returns how many. */
export function spawnCrowd(world, n, mix, place, opts) {
  let i = 0;
  for (; i < n && roomLeft(world) > 0; i++) {
    const [x, y] = place(i);
    spawnEnemy(world, world.rng.weighted(mix), x, y, opts);
  }
  return i;
}

/**
 * Let `n` machines arrive over `over` s (world.musters); returns the muster, whose `n` may still grow. What the field has no
 * room for stays away, or comes later if the muster `waits`.
 */
export function muster(world, { n, over, mix, place, opts, waits = false }) {
  const m = { n, sent: 0, t: 0, over, mix, place, opts, waits };
  world.musters.push(m);
  return m;
}

export function updateMusters(world, dt) {
  world.musters = world.musters.filter((m) => {
    m.t += dt;
    const due = Math.min(m.n, Math.ceil((m.n * m.t) / m.over));
    const came = spawnCrowd(world, due - m.sent, m.mix, m.place, m.opts);
    m.sent = m.waits ? m.sent + came : due;
    return m.t < m.over || (m.waits && m.sent < m.n);
  });
}

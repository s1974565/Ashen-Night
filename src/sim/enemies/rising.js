// Giants on their way up out of the ground where nobody saw them lie (world.rising). Until one stands it is nobody's business: not among world.enemies, so that nothing aims at it, hits it or is pushed by it, and it does nothing itself.
import { setState, spawnEnemy, wake } from './body.js';

/** One breaks out of the ground at (x, y) within t s and is one of the swarm from then on. more: what is set on it. Emits `giantRises {x, y, t, whole}`. */
export function breakOut(world, type, { x, y, abroad = false }, t, more) {
  const e = Object.assign(spawnEnemy(world, type, x, y, { abroad, walked: true, asleep: true }), { whole: true }, more);
  setState(e, 'rise', t);
  world.rising.push(e);
  world.events.emit('giantRises', { x, y, t, whole: true });
  return e;
}

/** Every step: whoever is up joins the others. */
export function updateRising(world, dt) {
  world.rising = world.rising.filter((e) => {
    if (e.dead) return false;
    e.st -= dt;
    if (e.st > 0) return true;
    setState(e, 'move');
    wake(world, e);
    return false;
  });
}

// Old positions that are awake (world.positions, director/positions.js) draw a share of the swarm away from the player: whoever is lured (e.lure) goes there as long as anybody there can fight.
import { POSITIONS } from '../config/index.js';
import { dist2 } from '../core/math.js';

const L = POSITIONS.lure;

/** The position that draws a machine that turns up at (x, y), or null: one out of so many (L.share), if one that can still fight is near. */
export function lureOf(world, x, y) {
  let best = null, bd = L.reach ** 2;
  for (const pos of world.positions ?? []) {
    const d2 = pos.holds ? dist2(pos.x, pos.y, x, y) : Infinity;
    if (d2 < bd) { bd = d2; best = pos; }
  }
  return best && world.rng.chance(L.share) ? best : null;
}

/** Whom machine e goes for at the position that draws it, `d` from the player: {t, kind}; null: nobody, it goes for whom it would. */
export function luredBy(e, d) {
  if (!e.lure.holds) { e.lure = null; return null; }
  if (e.sees && d < L.near) return null;
  let best = null, bd = Infinity;
  for (const m of e.lure.members) {
    const d2 = m.t.dead || m.t.hp <= 0 ? Infinity : dist2(m.t.x, m.t.y, e.x, e.y);
    if (d2 < bd) { bd = d2; best = m; }
  }
  return best;
}

/** The way there from where e is, null once it is on the ground of the position. */
export const wayTo = (e) => (e.lure && e.target && e.tk !== 'player' && dist2(e.lure.x, e.lure.y, e.x, e.y) > e.lure.r ** 2 ? e.lure.way.dir(e.x, e.y) : null);

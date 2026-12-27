// The player's side digs in at a line it holds: guns mounted at a gate, and a crew of machines that hold posts there. The crew of the last
// line walks on to the next by itself (the defence falls back, the breakthrough moves up).
import { DEFENCE } from '../../config/index.js';
import { dist2 } from '../../core/math.js';
import { spawnAlly } from '../allies.js';
import { addSentry } from '../sentries.js';
import { addGroup } from '../squad/state.js';

export const NORTH = -Math.PI / 2; // where the enemy is on both maps

/** Guns [[kind (DEFENCE.turrets), dx, dy]] around (x, y). */
export function mountGuns(world, { x, y }, turrets) {
  return turrets.map(([kind, dx, dy]) => addSentry(world, DEFENCE.turrets[kind], x + dx, y + dy, { aim: NORTH, town: true }));
}

const nearestOf = (sites, a) => sites.reduce((n, s) => (dist2(s.x, s.y, a.x, a.y) < dist2(n.x, n.y, a.x, a.y) ? s : n));

/** Send crew machine `a` to the post (x, y); it walks there by itself (sim/squad/brain.js). */
const post = (a, group, x, y) => Object.assign(a.ai, { group, postX: x, postY: y });

/**
 * Man the `crew` posts [[type, dx, dy]] at every site. Survivors of the line before walk to the posts nearest to them, new machines take what
 * is left, however full the field is. Survivors without a post wait in reserve behind the site nearest to them, as far back as the rally point.
 * veterans: those survivors, every crew that lives when left out.
 */
export function manPosts(world, { sites, crew, rally: [rx, ry], veterans = world.allies.filter((a) => !a.dead && a.crew) }) {
  const old = [...veterans];
  for (const s of sites) {
    const group = addGroup(world, s.x, s.y);
    for (const [type, dx, dy] of crew) {
      const x = s.x + dx, y = s.y + dy;
      const k = old.reduce((best, a, i) => (a.type === type && (best < 0 || dist2(a.x, a.y, x, y) < dist2(old[best].x, old[best].y, x, y)) ? i : best), -1);
      if (k >= 0) post(old.splice(k, 1)[0], group, x, y);
      else spawnAlly(world, type, x, y, { mode: 'hold', group, face: NORTH, crew: true });
    }
  }
  if (!old.length) return;
  const reserve = addGroup(world, rx, ry);
  old.forEach((a, i) => post(a, reserve, nearestOf(sites, a).x + (i - (old.length - 1) / 2) * DEFENCE.gather, ry));
}

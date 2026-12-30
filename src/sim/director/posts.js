// The player's side digs in at a line it holds: guns mounted at a gate, and a crew of machines that hold posts there. The crew of the last
// line walks on to the next by itself (the defence falls back, the breakthrough moves up).
import { DEFENCE } from '../../config/index.js';
import { besideGate, frontOf } from '../../core/gate.js';
import { taken } from '../../core/heads.js';
import { dist2 } from '../../core/math.js';
import { spawnAlly } from '../allies.js';
import { addSentry } from '../sentries.js';
import { addGroup } from '../squad/state.js';

/** Guns [[kind (of `kinds`), along it, behind it]] at a site; none where nobody put any. */
export function mountGuns(world, site, turrets = [], kinds = DEFENCE.turrets) {
  return turrets.map(([kind, u, v]) => addSentry(world, kinds[kind], ...besideGate(site, u, v), { aim: frontOf(site), town: true }));
}

const nearestOf = (sites, a) => sites.reduce((n, s) => (dist2(s.x, s.y, a.x, a.y) < dist2(n.x, n.y, a.x, a.y) ? s : n));

/** Send crew machine `a` to the post (x, y); it walks there by itself (sim/squad/brain.js). */
const post = (a, group, x, y) => Object.assign(a.ai, { group, postX: x, postY: y });

/**
 * Man the `crew` posts [[type, along it, behind it]] at every site. Survivors of the line before walk to the posts nearest to them, new machines take what
 * is left, however full the field is. Survivors without a post wait in reserve behind the site nearest to them, as far back as the rally point.
 * There are as many posts as the player's setting of the numbers makes of them, further ones in a second rank.
 * veterans: those survivors, every crew that lives when left out. fresh: false where nobody new comes, and what they cannot fill stays empty.
 */
export function manPosts(world, { sites, crew, rally: [rx, ry], veterans = world.allies.filter((a) => !a.dead && a.crew), fresh = true }) {
  const old = [...veterans];
  const posts = sites.flatMap((s) => {
    const group = addGroup(world, s.x, s.y);
    return crew.map(([type, u, v]) => ({ type, s, group, u, v }));
  });
  for (const { type, s, group, u, v } of taken(posts, world.swarm, (q) => q.type, (q) => ({ ...q, v: q.v + DEFENCE.rank }))) {
    const [x, y] = besideGate(s, u, v);
    const k = old.reduce((best, a, i) => (a.type === type && (best < 0 || dist2(a.x, a.y, x, y) < dist2(old[best].x, old[best].y, x, y)) ? i : best), -1);
    if (k >= 0) post(old.splice(k, 1)[0], group, x, y);
    else if (fresh) spawnAlly(world, type, x, y, { mode: 'hold', group, face: frontOf(s), crew: true });
  }
  if (!old.length) return;
  const reserve = addGroup(world, rx, ry);
  old.forEach((a, i) => post(a, reserve, nearestOf(sites, a).x + (i - (old.length - 1) / 2) * DEFENCE.gather, ry));
}

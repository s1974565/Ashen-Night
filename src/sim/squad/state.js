// Squad bookkeeping shared by every ally: groups (who fights together), the follow formation's anchor, who is already
// being shot at, big threats already called out and the radio clocks. Lives on world.squad, created on first use.
//
// The formation faces the side the swarm comes from (world.front), or the way the player has been going, never where the
// camera looks. It re-forms only once the player has moved ALLY_AI.formation.reanchor away or that side turns.
import { ALLY_AI } from '../../config/index.js';
import { angleDiff, norm } from '../../core/math.js';

const F = ALLY_AI.formation;

/** A value in [lo, hi] from the ally's own random stream. */
export const roll = (ai, [lo, hi]) => ai.rng.range(lo, hi);

/** Group id shared by every ally that follows the player. */
export const FOLLOW = 0;

/** The squad state on the world (created on first use). */
export function squadState(world) {
  if (world.squad) return world.squad;
  const p = world.player;
  const [hx, hy] = startHeading(world);
  const sq = {
    groups: new Map(), nextGroup: FOLLOW + 1,
    form: { x: p.x, y: p.y, hx, hy },
    claims: new Map(), // enemy id -> allies aiming at it
    spotted: new Set(), // ids of big enemies already called out
    calls: { any: -Infinity, kind: {} },
  };
  sq.groups.set(FOLLOW, newGroup(p.x, p.y));
  world.squad = sq;
  return sq;
}

/** Before the player has moved, "forward" is toward the middle of the arena (where the fight usually comes from). */
function startHeading(world) {
  const p = world.player;
  const [hx, hy] = norm(world.arena.w / 2 - p.x, world.arena.h / 2 - p.y);
  return hx || hy ? [hx, hy] : [0, -1];
}

const newGroup = (cx, cy) => ({ cx, cy, engaged: false, calmT: Infinity, spotter: null });

/** A new hold group defending (cx, cy); returns its id. */
export function addGroup(world, cx, cy) {
  const sq = squadState(world);
  const id = sq.nextGroup++;
  sq.groups.set(id, newGroup(cx, cy));
  return id;
}

/** Has a group been out of a fight for long enough to close up? */
export const isCalm = (group) => group.calmT >= F.close;

/** Point ally `ai` at enemy t (or null), keeping count of how many aim at each enemy. */
export function setTarget(sq, ai, t) {
  const old = ai.target, { claims } = sq;
  ai.target = t;
  if (old === t) return;
  if (old) {
    const n = claims.get(old.id) - 1;
    if (n > 0) claims.set(old.id, n); else claims.delete(old.id);
  }
  if (t) claims.set(t.id, (claims.get(t.id) || 0) + 1);
}

/** Re-anchor the follow formation when the player has really moved or the assault side turned. */
export function updateFormation(world) {
  const f = squadState(world).form, p = world.player;
  if (p.mode === 'dropping') return;
  const dx = p.x - f.x, dy = p.y - f.y, d = Math.hypot(dx, dy);
  const moved = d >= F.reanchor;
  const turned = world.front !== null && Math.abs(angleDiff(Math.atan2(f.hy, f.hx), world.front)) > F.turn;
  if (!moved && !turned) return;
  if (world.front !== null) { f.hx = Math.cos(world.front); f.hy = Math.sin(world.front); }
  else {
    const [hx, hy] = norm(f.hx * F.keep + (dx / d) * (1 - F.keep), f.hy * F.keep + (dy / d) * (1 - F.keep));
    if (hx || hy) { f.hx = hx; f.hy = hy; } else { f.hx = dx / d; f.hy = dy / d; } // a full reversal: take the new way
  }
  if (moved) { f.x = p.x; f.y = p.y; }
}

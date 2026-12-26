// Squad bookkeeping shared by every ally: groups (who fights together), the follow formation's anchor, who is already
// being shot at, big threats already called out and the radio clocks. Lives on world.squad, created on first use.
//
// The formation faces the side the swarm comes from (world.front), or the way the player has been going, never where the
// camera looks. It re-forms only once the player has moved ALLY_AI.formation.reanchor away, that side turns, or a fight
// starts or ends.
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
    form: { x: p.x, y: p.y, hx, hy, open: 1, rev: 0 },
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

/** Re-anchor the follow formation when the player has really moved, the assault side turned or a fight began or ended. */
export function updateFormation(world, group) {
  const f = squadState(world).form, p = world.player;
  if (p.mode === 'dropping') return;
  const open = group.calmT < F.close ? F.open : 1;
  const dx = p.x - f.x, dy = p.y - f.y, d = Math.hypot(dx, dy);
  const moved = d >= F.reanchor;
  const turned = world.front !== null && Math.abs(angleDiff(Math.atan2(f.hy, f.hx), world.front)) > F.turn;
  if (!moved && !turned && open === f.open) return;
  if (world.front !== null) { f.hx = Math.cos(world.front); f.hy = Math.sin(world.front); }
  else if (moved) {
    const [hx, hy] = norm(f.hx * F.keep + (dx / d) * (1 - F.keep), f.hy * F.keep + (dy / d) * (1 - F.keep));
    if (hx || hy) { f.hx = hx; f.hy = hy; } else { f.hx = dx / d; f.hy = dy / d; } // a full reversal: take the new way
  }
  if (moved) { f.x = p.x; f.y = p.y; }
  f.open = open;
  f.rev++;
}

/** The lowest formation slot no other follower of this role holds: a loss leaves a gap instead of moving everyone up. */
export function freeSlot(list, role) {
  for (let k = 0; ; k++) if (!list.some((a) => a.mode === 'follow' && a.ai.role === role && a.ai.slot === k)) return k;
}

/** Place k in the firing line: arcs ahead of the player filled from the middle outward, alternating sides. */
function lineSlot(k, out) {
  const L = F.line;
  let r = L.radius, side = 0;
  for (; ; r += L.row) {
    side = Math.floor(((L.max - L.gap) * r) / L.spacing) + 1; // places per side of this arc
    if (k < side * 2) break;
    k -= side * 2;
  }
  const a = (k % 2 ? 1 : -1) * (L.gap + (Math.floor(k / 2) * L.spacing) / r);
  out[0] = Math.cos(a) * r;
  out[1] = Math.sin(a) * r;
}

/**
 * Formation slot of a follower: the line in an arc ahead, rocket units just behind the player, heavies abreast on the
 * flanks. Personal offsets keep the shape from looking drilled.
 */
export function slotPoint(world, a, out) {
  const f = squadState(world).form, ai = a.ai, k = ai.slot;
  if (ai.role === 'line') lineSlot(k, out);
  else {
    const R = F[ai.role], side = k % 2 ? 1 : -1, rank = Math.floor(k / 2);
    out[0] = ai.role === 'rocket' ? -(R.depth + rank * R.depthStep) : R.depth;
    out[1] = side * (R.lateral + rank * R.lateralStep);
  }
  const dep = out[0] * f.open + ai.offDep, lat = out[1] * f.open + ai.offLat;
  out[0] = f.x + f.hx * dep - f.hy * lat;
  out[1] = f.y + f.hy * dep + f.hx * lat;
  return out;
}

// Squad bookkeeping shared by every ally: groups (who fights together), the follow formation's anchor, who is already
// being shot at, big threats already called out and the radio clocks. Lives on world.squad, created on first use.
//
// The formation faces the side the swarm comes from (world.front), or the way the player has been going, never where the
// camera looks. It re-forms only once the player has moved ALLY_AI.formation.reanchor away or that side turns.
import { ALLY_AI } from '../../config/index.ts';
import { angleDiff, norm } from '../../core/math.ts';
import type { Pair, GunTarget, AllyMind, Group, Squad, World } from '../types.ts';

const FORMATION = ALLY_AI.formation;

/** A value in [lo, hi] from the ally's own random stream. */
export const roll = (ai: AllyMind, [lo, hi]: readonly number[]) => ai.rng.range(lo, hi);

/** Group id shared by every ally that follows the player. */
export const FOLLOW = 0;

/** The squad state on the world (created on first use). */
export function squadState(world: World) {
  if (world.squad) return world.squad;
  const player = world.player;
  const [hx, hy] = startHeading(world);
  const squad: Squad = {
    groups: new Map(), nextGroup: FOLLOW + 1,
    form: { x: player.x, y: player.y, hx, hy },
    claims: new Map(), // enemy id -> allies aiming at it
    spotted: new Set(), // ids of big enemies already called out
    calls: { any: -Infinity, kind: {} },
  };
  squad.groups.set(FOLLOW, newGroup(player.x, player.y));
  world.squad = squad;
  return squad;
}

/** Before the player has moved, "forward" is toward the middle of the arena (where the fight usually comes from). */
function startHeading(world: World): Pair {
  const player = world.player;
  const [hx, hy] = norm(world.arena.w / 2 - player.x, world.arena.h / 2 - player.y);
  return hx || hy ? [hx, hy] : [0, -1];
}

const newGroup = (cx: number, cy: number): Group => ({ cx, cy, engaged: false, calmT: Infinity, spotter: null });

/** A new hold group defending (cx, cy); returns its id. */
export function addGroup(world: World, cx: number, cy: number) {
  const squad = squadState(world);
  const id = squad.nextGroup++;
  squad.groups.set(id, newGroup(cx, cy));
  return id;
}

/** Has a group been out of a fight for long enough to close up? */
export const isCalm = (group: Group) => group.calmT >= FORMATION.close;

/** Point ally `ai` at a target (or none), keeping count of how many aim at each enemy. */
export function setTarget(squad: Squad, ai: AllyMind, target: GunTarget | null | undefined) {
  const old = ai.target, { claims } = squad;
  ai.target = target;
  if (old === target) return;
  if (old) {
    const count = claims.get(old.id)! - 1;
    if (count > 0) claims.set(old.id, count); else claims.delete(old.id);
  }
  if (target) claims.set(target.id, (claims.get(target.id) || 0) + 1);
}

/** Re-anchor the follow formation when the player has really moved or the assault side turned. */
export function updateFormation(world: World) {
  const formation = squadState(world).form, player = world.player;
  if (player.mode === 'dropping') return;
  const dx = player.x - formation.x, dy = player.y - formation.y, distance = Math.hypot(dx, dy);
  const moved = distance >= FORMATION.reanchor;
  const turned = world.front !== null && Math.abs(angleDiff(Math.atan2(formation.hy, formation.hx), world.front)) > FORMATION.turn;
  if (!moved && !turned) return;
  if (world.front !== null) { formation.hx = Math.cos(world.front); formation.hy = Math.sin(world.front); }
  else {
    const [hx, hy] = norm(formation.hx * FORMATION.keep + (dx / distance) * (1 - FORMATION.keep), formation.hy * FORMATION.keep + (dy / distance) * (1 - FORMATION.keep));
    if (hx || hy) { formation.hx = hx; formation.hy = hy; } else { formation.hx = dx / distance; formation.hy = dy / distance; } // a full reversal: take the new way
  }
  if (moved) { formation.x = player.x; formation.y = player.y; }
}

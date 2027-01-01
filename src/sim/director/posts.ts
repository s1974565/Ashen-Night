import type { Point } from '../../core/math.ts';
import type { Ally, SentryDef, World } from '../types.ts';
// The player's side digs in at a line it holds: guns mounted at a gate, and a crew of machines that hold posts there. The crew of the last
// line walks on to the next by itself.
import { ALLIES, DEFENCE } from '../../config/index.ts';
import { besideGate, frontOf } from '../../core/world/gate.ts';
import { taken } from '../../core/battle/heads.ts';
import { dist2 } from '../../core/math.ts';
import { spawnAlly } from '../allies.ts';
import { addSentry } from '../sentries.ts';
import { addGroup } from '../squad/state.ts';

/** Guns [[kind (of `kinds`), along it, behind it]] at a site; none where nobody put any. */
export function mountGuns(world: World, site: Point & { rot?: number }, turrets: readonly (readonly [string,number,number])[] = [], kinds: Record<string, SentryDef> = DEFENCE.turrets) {
  return turrets.map(([kind, offsetX, offsetY]) => addSentry(world, kinds[kind], ...besideGate(site, offsetX, offsetY), { aim: frontOf(site), town: true }));
}

const nearestOf = (sites: (Point & { rot?: number })[], ally: Ally) => sites.reduce((point, otherPoint) => (dist2(otherPoint.x, otherPoint.y, ally.x, ally.y) < dist2(point.x, point.y, ally.x, ally.y) ? otherPoint : point));

/** Send crew machine `a` to the post (x, y); it walks there by itself (sim/squad/brain.ts). */
const post = (ally: Ally, group: number, positionX: number, positionY: number) => Object.assign(ally.ai, { group, postX: positionX, postY: positionY });

/**
 * Man the `crew` posts [[type, along it, behind it]] at every site. Survivors of the line before walk to the posts nearest to them, new machines take what
 * is left, however full the field is. Survivors without a post wait in reserve behind the site nearest to them, as far back as the rally point.
 * There are as many posts as the player's setting of the numbers makes of them, further ones in a second rank.
 * veterans: those survivors, every crew that lives when left out. fresh: false where nobody new comes, and what they cannot fill stays empty.
 */
export function manPosts(
  world: World,
  { sites, crew, rally: [rx, ry], veterans = world.allies.filter((ally) => !ally.dead && ally.crew), fresh = true }: { sites: (Point & { rot?: number })[], crew: readonly (readonly [string, number, number])[], rally: readonly number[], veterans?: Ally[], fresh?: boolean }
) {
  const old = [...veterans];
  const posts = sites.flatMap((point) => {
    const group = addGroup(world, point.x, point.y);
    return crew.map(([type, offsetX, offsetY]) => ({ type, s: point, group, u: offsetX, v: offsetY }));
  });
  for (const { type, s: point, group, u: offsetX, v: offsetY } of taken(
    posts, world.swarm, (candidate) => candidate.type,
    (candidate) => {
      // On a bridge the next full rank belongs to another weapon.
      const gap = 'door' in candidate.s ? 2 * ALLIES[candidate.type].radius : DEFENCE.rank;
      return { ...candidate, v: candidate.v + gap };
    }
  )) {
    const [positionX, positionY] = besideGate(point, offsetX, offsetY);
    const slot = old.reduce(
      (best, ally, index) => (ally.type === type && (best < 0 || dist2(ally.x, ally.y, positionX, positionY) < dist2(old[best].x, old[best].y, positionX, positionY)) ? index : best),
      -1
    );
    if (slot >= 0) post(old.splice(slot, 1)[0], group, positionX, positionY);
    else if (fresh) spawnAlly(world, type, positionX, positionY, { mode: 'hold', group, face: frontOf(point), crew: true });
  }
  if (!old.length) return;
  const reserve = addGroup(world, rx, ry);
  old.forEach((ally, index) => post(ally, reserve, nearestOf(sites, ally).x + (index - (old.length - 1) / 2) * DEFENCE.gather, ry));
}

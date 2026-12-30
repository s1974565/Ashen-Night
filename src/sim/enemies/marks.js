// Whom a giant's long arm is for: a great gun, a gate or another site, an ally, a wall or, now and then, the player, drawn anew for every beam, sweep and rain (ENEMY_AI.marks says how often each), among what
// stands in reach and before it. The walls of the last night are none: they are broken open already. Its feet go on after whom it goes for (senses.js); while it fires it turns to its mark.
import { ENEMIES, ENEMY_AI as AI } from '../../config/index.js';
import { angleDiff, dist2 } from '../../core/math.js';
import { breakable, footOf } from '../sentries.js';
import { standing } from '../sites.js';
import { coverOn, heightAt } from '../terrain.js';
import { heightOver } from './attacks.js';
import { radiusOf } from './body.js';
import { seen } from './senses.js';

const M = AI.marks, WALLS = new Set(M.walls);

/** How high it reaches where it stands. */
export const topOf = (world, e) => heightAt(world.map, e.x, e.y) + ENEMIES[e.type].height;

/** Everything of each kind that may be in reach. A gun it has to look up to by more than its height is none. */
const FIND = {
  player: ({ player: p }) => (p.mode === 'dropping' ? [] : [p]),
  gun: (world, e) => { const top = topOf(world, e); return world.sentries.filter((s) => s.kind === 'siege' && breakable(s) && footOf(world, s) < top); },
  site: ({ structures }) => structures.filter(standing),
  ally: ({ allies }) => allies.filter((a) => !a.dead),
  wall: ({ map }) => (map.anchors.refit ? [] : map.obstacles.filter((o) => WALLS.has(o.style))),
};
const KINDS = Object.keys(FIND), AS = { gun: 'sentry' };

/** May a giant go for the player now: one that has them near or was hurt by them, and only while no other has an attack out for them (ENEMY_AI.stands, .marks). */
function isPlayerFair(world, e) {
  const { player: p, time } = world;
  return time >= world.playerMarked && (time - e.foughtAt < AI.stands.grudge || dist2(p.x, p.y, e.x, e.y) < AI.stands.near ** 2);
}

/** An attack that is for the player has begun and is over in `lasts` s: none of the giants begins another until a while after that. */
export const claimPlayer = (world, lasts) => { world.playerMarked = world.time + lasts + M.rest; };

/** Is there nothing between the mouth of e and t? */
function inSight(world, e, t, kind) {
  const { height, beam } = ENEMIES[e.type], from = [e.x, e.y, heightAt(world.map, e.x, e.y) + height * beam.mouth], to = [t.x, t.y, heightAt(world.map, t.x, t.y) + heightOver(world, t, kind)];
  return coverOn(world.map, from, to, { spare: radiusOf(t) + beam.width / 2 + (kind === 'wall' ? AI.cover.wall : 0), but: t }) === 1;
}

/** No more than M.looks of them, any: one does not look along the line to every stone of a wall. */
const pickSome = (rng, all) => (all.length <= M.looks ? all : Array.from({ length: M.looks }, () => rng.pick(all)));

/** {t, kind ('player' | 'sentry' | 'site' | 'ally' | 'wall')} between `least` and `most` away, one that is not `but` and before e, with nothing between it and the mouth of e if it takes a `straight` line; null when nobody is there. */
export function drawMark(world, e, least, most, straight = false, but = null) {
  const near = (t) => { const d2 = dist2(t.x, t.y, e.x, e.y); return t !== but && d2 > least * least && d2 < most * most; };
  const ahead = (t) => Math.abs(angleDiff(e.facing, Math.atan2(t.y - e.y, t.x - e.x))) < M.arc;
  const found = {}, open = {};
  for (const kind of KINDS) {
    const all = pickSome(world.rng, FIND[kind](world, e).filter((t) => near(t) && ahead(t))).filter((t) => !straight || inSight(world, e, t, AS[kind] ?? kind));
    if (all.length) found[kind] = all;
    if (all.length && kind !== 'player') open[kind] = M.share[kind];
  }
  const others = Object.keys(open).length > 0;
  if (found.player && isPlayerFair(world, e) && (!others || world.rng.chance(M.player))) return { t: found.player[0], kind: 'player' };
  if (!others) return null;
  const kind = world.rng.weighted(open);
  return { t: world.rng.pick(found[kind]), kind: AS[kind] ?? kind };
}

/** From now on, in this step, e sees nothing but `mark` (senses.js seen). */
export function lookAt(world, e, { t, kind }) {
  const dx = t.x - e.x, dy = t.y - e.y, d = Math.hypot(dx, dy) || 1;
  Object.assign(seen, { t, kind, x: t.x, y: t.y, d, ux: dx / d, uy: dy / d, r: radiusOf(t), up: heightOver(world, t, kind), ok: true });
}

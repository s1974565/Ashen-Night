// What a machine goes after and the way it wants to go. Behaviours read the sensed target (`seen`) and write the wanted
// heading (`steer`); both are scratch, refilled for each machine (no allocation in the hot loop).
import { ENEMY_AI as AI } from '../../config/index.js';
import { clamp, dist2, norm } from '../../core/math.js';
import { nearestOn } from '../../core/gate.js';
import { nearestOfOurs } from '../quarry.js';
import { keeps } from '../grip.js';
import { luredBy, wayTo } from '../lure.js';
import { radiusOf, roll } from './body.js';

// the target: what, its nearest point, which kind, distance, direction, radius, how high over the ground it is aimed at (marks.js), can it be hit
export const seen = { t: null, x: 0, y: 0, kind: 'player', d: 0, ux: 1, uy: 0, r: 0, up: 0, ok: true };
export const steer = { x: 0, y: 0, speed: 0 }; // wanted heading and speed multiplier (of def.speed)

function gone(t) {
  return t.dead || t.hp <= 0 || (t.wall && (t.o.dead || t.o.open || t.o.hp <= 0)) || (t.kind === 'truck' && t.state !== 'driving') || (t.kind === 'train' && t.state !== 'stand');
}

function goFor(e, t, kind) {
  e.target = t;
  e.tk = kind;
}

/**
 * Whom it goes for: what it is at already (grip.js), or else the player in its sight (ENEMY_AI.sight) or whom it has a grudge against, unless another of the player's side is near and nearer; beyond that the nearest of the
 * player's side, or the player where nothing else is left. One that an old position draws goes there (lure.js). It changes from one to another only where that is clearly nearer (`swap`), or two that are equally far would have it run to and fro.
 */
export function pickTarget(world, e, def) {
  const p = world.player, d2 = p.mode === 'dropping' ? Infinity : dist2(p.x, p.y, e.x, e.y);
  if (e.grip && keeps(world, e, d2)) return void (e.retarget = roll(world, AI.grip.look));
  e.retarget = roll(world, AI.retarget);
  const sight = (def.sight ?? AI.sight) * (e.sees ? AI.sightKeep : 1), angry = world.time < e.grudge, d = Math.sqrt(d2);
  e.sees = p.mode !== 'dropping' && (angry || d < sight);
  if (e.sees && (angry || def.sight)) return goFor(e, null, 'player');
  const lure = e.lure && luredBy(e, d);
  if (lure) return goFor(e, lure.t, lure.kind);
  const t = e.target && e.tk !== 'resident' && e.tk !== 'person' && !gone(e.target) ? e.target : null, at = t && nearestOn(t, e.x, e.y), far = t ? Math.hypot(at.x - e.x, at.y - e.y) : Infinity;
  const free = e.sees && (d < far * AI.swap || far > AI.near / AI.swap), { t: other, kind } = nearestOfOurs(world, e.x, e.y, free ? Math.min(AI.near, d * AI.swap) : far * AI.swap);
  if (other) goFor(e, other, kind);
  else if (free || !t) goFor(e, null, 'player');
}

export function sense(world, e) {
  if (e.target && gone(e.target)) { e.target = e.grip = null; e.tk = 'player'; e.retarget = 0; }
  const t = e.target || world.player;
  ({ x: seen.x, y: seen.y } = nearestOn(t, e.x, e.y));
  const dx = seen.x - e.x, dy = seen.y - e.y;
  const d = Math.hypot(dx, dy);
  seen.t = t;
  seen.kind = e.tk;
  seen.r = radiusOf(t);
  seen.up = 0;
  seen.d = d;
  seen.ux = d > 1e-6 ? dx / d : 1;
  seen.uy = d > 1e-6 ? dy / d : 0;
  seen.ok = e.target !== null ? !e.target.wall : world.player.mode !== 'dropping';
}

/** Head for the target: ground units follow a flow field around buildings, the one toward the player or the one toward the rest of the player's side. */
export function seek(world, e, def) {
  steer.x = seen.ux;
  steer.y = seen.uy;
  if (!def.flying && !def.strides && !e.scales && seen.kind !== 'person' && seen.kind !== 'wall' && (seen.kind === 'player' || seen.d > seen.r + AI.straight)) {
    const [dx, dy] = seen.kind === 'player' ? world.nav.dir(e.x, e.y) : wayTo(e) ?? world.nav.toOurs(e.x, e.y);
    if (dx || dy) { steer.x = dx; steer.y = dy; }
  }
  if (e.flank) arc(e);
}

/** Flankers swing wide: the heading turns toward their side, less and less as they close in. */
function arc(e) {
  const F = AI.flank;
  const a = e.flank * F.angle * clamp((seen.d - F.close) / (F.far - F.close), 0, 1);
  if (!a) return;
  const c = Math.cos(a), s = Math.sin(a), x = steer.x;
  steer.x = x * c - steer.y * s;
  steer.y = x * s + steer.y * c;
}

/** Mix the heading with the perpendicular (orbiting or weaving); keeps it unit length. */
export function sidestep(e, amount) {
  const px = -steer.y * e.orbit, py = steer.x * e.orbit;
  const [x, y] = norm(steer.x + px * amount, steer.y + py * amount);
  steer.x = x;
  steer.y = y;
}

/** In step with its pack while the target is far (AI.march); true while it is. */
export function march(world, e, def) {
  if (!e.march || seen.d <= AI.march.close) return (e.march = false);
  seek(world, e, def);
  return true;
}

export function inReach(def) {
  return seen.d < seen.r + def.radius + AI.contactReach;
}

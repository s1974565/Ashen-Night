// What a machine goes after and the way it wants to go. Behaviours read the sensed target (`seen`) and write the wanted
// heading (`steer`); both are scratch, refilled for each machine (no allocation in the hot loop).
import { ENEMY_AI as AI } from '../../config/index.js';
import { clamp, dist2, norm } from '../../core/math.js';
import { breakable } from '../sentries.js';
import { nearestSite, nearestX } from '../sites.js';
import { radiusOf, roll } from './body.js';

// the target: what, its nearest point, which kind, distance, direction, radius, can it be hit
export const seen = { t: null, x: 0, y: 0, kind: 'player', d: 0, ux: 1, uy: 0, r: 0, ok: true };
export const steer = { x: 0, y: 0, speed: 0 }; // wanted heading and speed multiplier (of def.speed)

function gone(t) {
  return t.dead || t.hp <= 0 || (t.kind === 'truck' && t.state !== 'driving');
}

export function pickTarget(world, e, def) {
  e.retarget = roll(world, AI.retarget);
  e.target = null;
  e.tk = 'player';
  if (def.boss) return;
  const p = world.player;
  const rng = world.rng;
  let best = null, bd = AI.allyAggro ** 2, kind = 'ally';
  for (const a of world.allies) {
    const d2 = a.dead ? Infinity : dist2(a.x, a.y, e.x, e.y);
    if (d2 < bd) { bd = d2; best = a; }
  }
  for (const s of world.sentries) {
    const d2 = breakable(s) ? dist2(s.x, s.y, e.x, e.y) : Infinity;
    if (d2 < bd) { bd = d2; best = s; kind = 'sentry'; }
  }
  if (best && bd < dist2(p.x, p.y, e.x, e.y) && rng.chance(AI.allyBias)) {
    e.target = best;
    e.tk = kind;
    return;
  }
  if (def.guards) return;
  const r = rng.next();
  if (r < (world.mission.siteBias ?? AI.siteBias)) e.target = nearestSite(world, e.x, e.y);
  else if (r < AI.truckBias) e.target = nearestTruck(world, e);
  if (e.target) e.tk = 'site';
}

function nearestTruck(world, e) {
  let best = null, bd = Infinity;
  for (const t of world.trucks) {
    const d2 = t.state === 'driving' ? dist2(t.x, t.y, e.x, e.y) : Infinity;
    if (d2 < bd) { bd = d2; best = t; }
  }
  return best;
}

export function sense(world, e) {
  if (e.target && gone(e.target)) { e.target = null; e.tk = 'player'; }
  const t = e.target || world.player;
  seen.x = nearestX(t, e.x);
  seen.y = t.y;
  const dx = seen.x - e.x, dy = seen.y - e.y;
  const d = Math.hypot(dx, dy);
  seen.t = t;
  seen.kind = e.tk;
  seen.r = radiusOf(t);
  seen.d = d;
  seen.ux = d > 1e-6 ? dx / d : 1;
  seen.uy = d > 1e-6 ? dy / d : 0;
  seen.ok = e.target !== null || world.player.mode !== 'dropping';
}

/** Is the way there the player's? A walled site is reached the way the player is, until it is close. */
const byField = () => seen.kind === 'player' || (seen.t.walled && seen.d > AI.siteNear);

/** Head for the target: ground units hunting the player follow the flow field around buildings. */
export function seek(world, e, def) {
  steer.x = seen.ux;
  steer.y = seen.uy;
  if (byField() && !def.flying && !def.strides) {
    const [dx, dy] = world.nav.dir(e.x, e.y);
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

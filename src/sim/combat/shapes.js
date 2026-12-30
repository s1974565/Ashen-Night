// Shots at the large machines meet the shape these are drawn with (models/figure.js), in the stance they have in this moment (enemies/stance.js), and nothing where nothing is drawn.
import { ENEMIES, VISUALS } from '../../config/index.js';
import { lerp } from '../../core/math.js';
import { SHELL, WEAK, bodyOf, figureOf, gaitFoot, meetFigure } from '../../models/figure.js';

const TOP = 2, O = [0, 0, 0], D = [0, 0, 0], NEAR = 1.3; // NEAR: × the reach of a figure, within which its shape is looked at: room for a stride and a rearing body; TOP: × the height of a figure, from where what falls on it comes
const legsOf = new WeakMap(), MET = { at: 0, part: 'shell' }, POSE = { phase: 0, amp: 0, atk: 0, open: 0, rear: 0, stamp: 0 }; // reused
const FOOT = { ahead: 0, up: 0, right: 0 }, PLACE = { x: 0, y: 0, up: 0 }; // reused
const ACTS = { attack: 'atk', rear: 'rear', stamp: 'stamp' };

/** The way (x ahead, y up, z to the right; from the middle of its foot) as the model sees it. */
function into(out, x, y, z, { pitch, roll, sx, sy }, c, s) {
  const ax = x * c + z * s, az = z * c - x * s, cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
  const bx = ax * cp + y * sp, by = y * cp - ax * sp;
  out[0] = bx / sx;
  out[1] = (by * cr + az * sr) / sy;
  out[2] = (az * cr - by * sr) / sx;
}

/** The ray O, D meets the figure of e in its stance before `max` of D: {at, part} (reused), or null. */
function meet(e, figure, max) {
  const { stance: s } = e;
  POSE.atk = POSE.rear = POSE.stamp = 0;
  if (ACTS[s.act]) POSE[ACTS[s.act]] = s.atk - s.sag;
  POSE.phase = s.phase;
  POSE.amp = s.amp;
  POSE.open = s.open;
  if (!legsOf.has(e)) legsOf.set(e, new Map());
  const met = meetFigure(figure, POSE, O, D, max, legsOf.get(e), s.age);
  if (!met) return null;
  MET.at = met.at;
  MET.part = met.tag === SHELL ? 'shell' : met.tag === WEAK || inBelt(e, met.up / figure.height) ? 'weak' : isTorn(e, met.at) ? 'torn' : 'shell';
  return MET;
}

/**
 * How far along its way over the ground a shot meets e, at most `max`, and which part of it ('weak', 'torn', 'shell'): {at, part} (reused), or null. (ox, oy): from the shot to the middle of e; (dx, dy): its way, a unit vector; z: how high it
 * is over the foot of e; slope: what it climbs per unit.
 */
export function meetShape(e, ox, oy, dx, dy, z, slope, max) {
  const { stance: s } = e, figure = figureOf(e.type, bodyOf(e)), along = ox * dx + oy * dy, reach = figure.far * s.sx * NEAR;
  if (ox * ox + oy * oy - along * along > reach * reach || along + reach < 0 || along - reach > max) return null;
  const c = Math.cos(e.facing), n = Math.sin(e.facing);
  into(O, -ox, z - s.over, -oy, s, c, n);
  into(D, dx, slope, dy, s, c, n);
  return meet(e, figure, max);
}

/** Does something that falls straight down on e, (x, y) from its middle, land where its shell is torn open? */
export function tornUnder(e, x, y) {
  const { stance: s } = e, figure = figureOf(e.type, bodyOf(e)), c = Math.cos(e.facing), n = Math.sin(e.facing), high = figure.height * s.sy * TOP;
  into(O, x, high, y, s, c, n);
  into(D, 0, -1, 0, s, c, n);
  return meet(e, figure, high)?.part === 'torn';
}

/** Is this share of the height of e within its weak belt, which is as wide as its mouth is open? */
function inBelt({ type, stance: { open } }, share) {
  const { band, shut } = ENEMIES[type].weak;
  return share >= lerp(shut[0], band[0], open) && share <= lerp(shut[1], band[1], open);
}

/** Is the place `at` along the ray O, D within one of the wounds that the slabs it has lost left (VISUALS.giants)? */
function isTorn({ type, slabs }, at) {
  const { at: wounds, r } = VISUALS.giants[type].wounds, x = O[0] + D[0] * at, y = O[1] + D[1] * at, z = O[2] + D[2] * at;
  return wounds.some(([ahead, up, right], i) => i < slabs && (x - ahead) ** 2 + (y - up) ** 2 + (z - right) ** 2 < r * r);
}

/** Puts into `out` {x, y (from its middle), up (over its foot)} where a point `ahead`, `up` and `right` (model units) of the body of e is in its stance. */
export function placeOf(e, { ahead, up, right = 0 }, out) {
  const { pitch, sx, sy, over } = e.stance, along = ahead * sx * Math.cos(pitch) - up * sy * Math.sin(pitch), side = right * sx, c = Math.cos(e.facing), s = Math.sin(e.facing);
  out.x = c * along - s * side;
  out.y = s * along + c * side;
  out.up = over + ahead * sx * Math.sin(pitch) + up * sy * Math.cos(pitch);
}

/** Calls visit(x, y, r) for every foot of a giant e, where its walk has it now. */
export function eachFoot(e, visit) {
  const { stance: s } = e;
  for (const { ahead, right, r, phase } of figureOf(e.type, bodyOf(e)).feet) {
    FOOT.ahead = ahead + gaitFoot(s.phase + phase)[0] * s.amp;
    FOOT.right = right;
    placeOf(e, FOOT, PLACE);
    visit(e.x + PLACE.x, e.y + PLACE.y, r * s.sx);
  }
}

/** How tall a machine may be to walk between the legs of a giant e. */
export const roomUnder = (e) => figureOf(e.type, bodyOf(e)).under * e.stance.sx;

import type { Stance, Enemy } from '../types.ts';
import type { Figure, Legs } from '../../models/figure.ts';
import type { Point } from '../../core/math.ts';
// Shots at the large machines meet the shape these are drawn with (models/figure.ts), in the stance they have in this moment (enemies/stance.ts), and nothing where nothing is drawn.
import { ENEMIES, VISUALS } from '../../config/index.ts';
import { lerp } from '../../core/math.ts';
import { SHELL, WEAK, bodyOf, figureOf, gaitFoot, meetFigure } from '../../models/figure.ts';

const TOP = 2, ORIGIN = [0, 0, 0], DIRECTION = [0, 0, 0], NEAR = 1.3; // NEAR: × the reach of a figure, within which its shape is looked at: room for a stride and a rearing body; TOP: × the height of a figure, from where what falls on it comes
type Shaped = Pick<Enemy, 'type' | 'slabs' | 'id' | 'stance' | 'facing'>;
const legsOf = new WeakMap<Shaped, Legs>(), MET = { at: 0, part: 'shell' }, POSE = { phase: 0, amp: 0, atk: 0, open: 0, rear: 0, stamp: 0 }; // reused
const FOOT = { ahead: 0, up: 0, right: 0 }, PLACE = { x: 0, y: 0, up: 0 }; // reused
const ACTS: Record<string, keyof typeof POSE> = { attack: 'atk', rear: 'rear', stamp: 'stamp' };

/** The way (x ahead, y up, z to the right; from the middle of its foot) as the model sees it. */
function into(out: number[], worldX: number, worldY: number, height: number, { pitch, roll, sx, sy }: Stance, cosine: number, sine: number) {
  const ax = worldX * cosine + height * sine, az = height * cosine - worldX * sine, cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
  const bx = ax * cp + worldY * sp, by = worldY * cp - ax * sp;
  out[0] = bx / sx;
  out[1] = (by * cr + az * sr) / sy;
  out[2] = (az * cr - by * sr) / sx;
}

/** The ray O, D meets the figure of e in its stance before `max` of D: {at, part} (reused), or null. */
function meet(enemy: Shaped, figure: Figure, max: number) {
  const stance = enemy.stance!;
  POSE.atk = POSE.rear = POSE.stamp = 0;
  if (ACTS[stance.act]) POSE[ACTS[stance.act]] = stance.atk - stance.sag;
  POSE.phase = stance.phase;
  POSE.amp = stance.amp;
  POSE.open = stance.open;
  if (!legsOf.has(enemy)) legsOf.set(enemy, new Map());
  const met = meetFigure(figure, POSE, ORIGIN, DIRECTION, max, legsOf.get(enemy)!, stance.age);
  if (!met) return null;
  MET.at = met.at;
  MET.part = met.tag === SHELL ? 'shell' : met.tag === WEAK || inBelt(enemy, met.up / figure.height) ? 'weak' : isTorn(enemy, met.at) ? 'torn' : 'shell';
  return MET;
}

/**
 * How far along its way over the ground a shot meets e, at most `max`, and which part of it ('weak', 'torn', 'shell'): {at, part} (reused), or null. (ox, oy): from the shot to the middle of e; (dx, dy): its way, a unit vector; z: how high it
 * is over the foot of e; slope: what it climbs per unit.
 */
export function meetShape(enemy: Shaped, ox: number, oy: number, dx: number, dy: number, height: number, slope: number, max: number) {
  const stance = enemy.stance!, figure = figureOf(enemy.type, bodyOf(enemy)), along = ox * dx + oy * dy, reach = figure.far * stance.sx * NEAR;
  if (ox * ox + oy * oy - along * along > reach * reach || along + reach < 0 || along - reach > max) return null;
  const cosine = Math.cos(enemy.facing), sine = Math.sin(enemy.facing);
  into(ORIGIN, -ox, height - stance.over, -oy, stance, cosine, sine);
  into(DIRECTION, dx, slope, dy, stance, cosine, sine);
  return meet(enemy, figure, max);
}

/** Does something that falls straight down on e, (x, y) from its middle, land where its shell is torn open? */
export function tornUnder(enemy: Enemy, worldX: number, worldY: number) {
  const stance = enemy.stance!, figure = figureOf(enemy.type, bodyOf(enemy)), cosine = Math.cos(enemy.facing), sine = Math.sin(enemy.facing), high = figure.height * stance.sy * TOP;
  into(ORIGIN, worldX, high, worldY, stance, cosine, sine);
  into(DIRECTION, 0, -1, 0, stance, cosine, sine);
  return meet(enemy, figure, high)?.part === 'torn';
}

/** Is this share of the height of e within its weak belt, which is as wide as its mouth is open? */
function inBelt({ type, stance }: Shaped, share: number) {
  const { open } = stance!;
  const { band, shut } = ENEMIES[type].weak!;
  return share >= lerp(shut![0], band![0], open) && share <= lerp(shut![1], band![1], open);
}

/** Is the place `at` along the ray O, D within one of the wounds that the slabs it has lost left (VISUALS.giants)? */
function isTorn({ type, slabs }: Shaped, at: number) {
  const { at: wounds, r: radius } = VISUALS.giants[type].wounds, worldX = ORIGIN[0] + DIRECTION[0] * at, worldY = ORIGIN[1] + DIRECTION[1] * at, height = ORIGIN[2] + DIRECTION[2] * at;
  return wounds.some(([ahead, up, right], index) => index < slabs && (worldX - ahead) ** 2 + (worldY - up) ** 2 + (height - right) ** 2 < radius * radius);
}

/** Puts into `out` {x, y (from its middle), up (over its foot)} where a point `ahead`, `up` and `right` (model units) of the body of e is in its stance. */
export function placeOf(enemy: Enemy, { ahead, up, right = 0 }: { ahead: number; up: number; right?: number }, out: Point & { up: number }) {
  const { pitch, sx, sy, over } = enemy.stance!, along = ahead * sx * Math.cos(pitch) - up * sy * Math.sin(pitch), side = right * sx, cosine = Math.cos(enemy.facing), sine = Math.sin(enemy.facing);
  out.x = cosine * along - sine * side;
  out.y = sine * along + cosine * side;
  out.up = over + ahead * sx * Math.sin(pitch) + up * sy * Math.cos(pitch);
}

/** Calls visit(x, y, r) for every foot of a giant e, where its walk has it now. */
export function eachFoot(enemy: Enemy, visit: (worldX: number, worldY: number, radius: number) => void) {
  const stance = enemy.stance!;
  for (const { ahead, right, r: radius, phase } of figureOf(enemy.type, bodyOf(enemy)).feet) {
    FOOT.ahead = ahead + gaitFoot(stance.phase + phase)[0] * stance.amp;
    FOOT.right = right;
    placeOf(enemy, FOOT, PLACE);
    visit(enemy.x + PLACE.x, enemy.y + PLACE.y, radius * stance.sx);
  }
}

/** How tall a machine may be to walk between the legs of a giant e. */
export const roomUnder = (enemy: Enemy) => figureOf(enemy.type, bodyOf(enemy)).under * enemy.stance!.sx;

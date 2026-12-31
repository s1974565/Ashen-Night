import type { Mix, EnemyDef, Enemy, GunTarget } from '../types.ts';
// Where a shot meets a machine, and where whoever shoots at one aims.
import { ENEMIES, ENEMY_AI, PLAYER } from '../../config/index.ts';
import { isShaped } from '../../models/figure.ts';
import { aimAt } from './aims.ts';
import { SOFTEST, hitFactor } from './armor.ts';
import { scuteToward } from './scutes.ts';
import { meetShape, placeOf } from './shapes.ts';

const COS_WEAK = Math.cos(ENEMY_AI.weakArc);
const inBand = (band: readonly number[], fraction: number) => fraction >= band[0] && fraction <= band[1];

/**
 * Where to aim at a simple body, as shares of its height. body: for a gun that does not look for the weak spot (under a plate that ends above the ground, and beside the weak band), weak: the middle of that band, soft: for one that goes for the softest that shows from any side,
 * bulk: where there is the most of it, for a rocket, high: its upper part, over what hides the rest.
 */
const MARKS: Record<string, Mix> = Object.fromEntries(Object.entries(ENEMIES).filter(([, def]) => !isShaped(def)).map(([type, { plate, weak }]) => {
  const under = plate && plate.band[0] > 0, top = under ? plate.band[0] : 1;
  const [lo, hi] = weak?.band ?? [top, top], body = lo >= top - hi ? Math.min(lo, top) / 2 : (hi + top) / 2, spot = weak ? (lo + hi) / 2 : body;
  return [type, { body, weak: spot, soft: SOFTEST[type].spot ? spot : under ? top / 2 : 0.5, bulk: 0.5, high: 0.8 }];
}));

const MARK = { x: 0, y: 0, up: 0, rim: 0 }; // markOn's answer (reused)

/**
 * Where to aim at e as it stands now from (x, y), or without that from anywhere, at its `spot` ('weak', 'body', 'soft', 'bulk' or 'high', as in MARKS): {x, y (from its middle), up (over the ground under it), rim (how far before that a level shot at a simple body ends; 0 of one with a shape, for a shot at a place within that meets it on its way)}. Of one with a shape it is a place where there is something to be met; its soft spot is the weak one
 * if that shows from all sides.
 */
export function markOn(enemy: GunTarget, spot: string, worldX?: number, worldY?: number) {
  const { type, z: heightZ = 0 } = enemy, { height, radius } = ENEMIES[type];
  if (MARKS[type] || !('facing' in enemy)) {
    MARK.x = MARK.y = 0;
    MARK.up = height * MARKS[type][spot];
    MARK.rim = radius;
  } else {
    placeOf(enemy, aimAt(enemy, spot === 'high' ? spot : spot === 'weak' || (spot === 'soft' && SOFTEST[type].spot) ? 'weak' : 'body', worldX, worldY), MARK);
    MARK.rim = 0;
  }
  MARK.up += heightZ;
  return MARK;
}

/** Does the weak point of e show from (x, y)? */
function weakShows(enemy: Enemy, worldX: number, worldY: number) {
  const { weak } = ENEMIES[enemy.type], dx = enemy.x - worldX, dy = enemy.y - worldY, along = (Math.cos(enemy.facing) * dx + Math.sin(enemy.facing) * dy) / (Math.hypot(dx, dy) || 1);
  return !!weak && (weak.side === 'any' || (weak.side === 'back' ? along : -along) > COS_WEAK);
}

/** Which spot of e somebody at (x, y) aims at who does not always go for the weak point: that, if `weak` and it shows, or the body. */
export const spotFrom = (enemy: GunTarget, worldX: number, worldY: number, weak: boolean) => (weak && 'facing' in enemy && weakShows(enemy, worldX, worldY) ? 'weak' : 'body');

const MET = { at: Infinity, part: 'shell', scute: -1 }; // meetAt's answer (reused)
const TOP = 0.8; // a weak band that reaches this far up holds what comes in from above as well
const SIN_WEAK = Math.sin(ENEMY_AI.weakArc);

/** Nearest visible point on a simple body's weak band or top, relative to its foot. */
export function bandDistance(enemy: Enemy, x: number, y: number, z: number, visible?: (x: number, y: number, z: number) => boolean) {
  const { weak, radius, height } = ENEMIES[enemy.type];
  if (!weak?.band) return Infinity;
  const distance = Math.hypot(x, y);
  let ux = distance ? x / distance : 1, uy = distance ? y / distance : 0;
  if (weak.side !== 'any') {
    const sign = weak.side === 'back' ? -1 : 1;
    const fx = sign * Math.cos(enemy.facing), fy = sign * Math.sin(enemy.facing);
    if (fx * ux + fy * uy < COS_WEAK) {
      const edge = fx * uy < fy * ux ? -SIN_WEAK : SIN_WEAK;
      ux = COS_WEAK * fx - edge * fy;
      uy = COS_WEAK * fy + edge * fx;
    }
  }
  const projection = x * ux + y * uy, top = z >= height && weak.band[1] >= TOP;
  if (!top && projection < radius - 1e-6) return Infinity; // the body itself hides the band
  const rim = top ? Math.min(radius, Math.max(0, projection)) : radius;
  let up = top ? height : Math.max(height * weak.band[0], Math.min(height * weak.band[1], z));
  if (visible && !visible(ux * rim, uy * rim, up)) {
    // A dome can cover only the lower end of the band.
    let high = height * weak.band[1];
    if (top || !visible(ux * rim, uy * rim, high)) return Infinity;
    for (let i = 0; i < 8; i++) {
      const mid = (up + high) / 2;
      if (visible(ux * rim, uy * rim, mid)) high = mid;
      else up = mid;
    }
    up = high;
  }
  return Math.hypot(x - ux * rim, y - uy * rim, z - up);
}

/** front is the cosine of the hit angle relative to the body's facing. Unaimed shots have no height fraction. */
function partAt({ weak, plate, flank }: EnemyDef, front: number, frac: number | undefined, top = false) {
  if (weak?.band && frac !== undefined && (top ? weak.band[1] >= TOP : inBand(weak.band, frac)) && (weak.side === 'any' || (weak.side === 'back' ? -front : front) > COS_WEAK)) return 'weak';
  if (!plate) return 'shell';
  if (frac !== undefined && (top ? plate.band[1] < 1 : !inBand(plate.band, frac))) return 'soft';
  if (front > Math.cos(plate.arc)) return 'shell';
  return flank && front > Math.cos(flank.arc) ? 'flank' : 'soft';
}

/** A shot meets the cylinder around e, `rim` wide and a little higher and deeper than it is (PLAYER.aim): how far along its way, or Infinity, and which part of a simple body. */
function meetBody(enemy: Enemy, def: EnemyDef, ox: number, oy: number, dx: number, dy: number, height: number | undefined, slope: number, rim: number) {
  const along = ox * dx + oy * dy, off2 = ox * ox + oy * oy - along * along;
  MET.at = Infinity;
  if (off2 >= rim * rim) return;
  const half = Math.sqrt(rim * rim - off2), out = along + half, aimed = height !== undefined;
  if (out < 0) return;
  let at = Math.max(0, along - half), top = false;
  if (aimed) {
    const lean = def.flying ? PLAYER.aim.flyerLean : PLAYER.aim.lean, up = height + slope * at, down = (def.height - height) / slope, below = (-lean - height) / slope;
    if (up > def.height && slope < 0 && down < out) (at = down), (top = true); // it comes down on its top
    else if (up < -lean && slope > 0 && below < out) at = below; // up into it from underneath
    else if (up < -lean || up > def.height + lean) return;
  }
  MET.at = at;
  const worldX = dx * at - ox, worldY = dy * at - oy, front = (Math.cos(enemy.facing) * worldX + Math.sin(enemy.facing) * worldY) / (Math.hypot(worldX, worldY) || 1);
  MET.part = isShaped(def) ? 'shell' : partAt(def, front, aimed ? (height + slope * at) / def.height : undefined, top);
  if (enemy.scutes) MET.scute = scuteToward(enemy, worldX, worldY);
}

/**
 * How far along its way a shot meets e (`at`, Infinity: nowhere before `max`), and what of it: `part` ('weak', 'soft', 'flank', 'torn', 'shell'), `scute`: which plate of a nest stands before that, or -1. A large machine is met by the shape it is drawn with
 * (shapes.ts), in a line; a simple body, and a plate that still stands around a nest, by the cylinder around it. (ox, oy): from the shot to the middle of e, (dx, dy): its way, a unit vector; z: its height over the foot of e now
 * (undefined for unaimed fire), slope: what it gains per unit, pad: its own radius.
 */
export function meetAt(enemy: Enemy, ox: number, oy: number, dx: number, dy: number, height: number | undefined, slope: number, pad = 0, max = Infinity) {
  const def = ENEMIES[enemy.type], shaped = height !== undefined && isShaped(def);
  MET.scute = -1;
  if (!shaped || enemy.scutes) meetBody(enemy, def, ox, oy, dx, dy, height, slope, def.radius + pad);
  if (!shaped || (MET.scute >= 0 && MET.at < Infinity)) return MET;
  const met = meetShape(enemy, ox, oy, dx, dy, height, slope, max);
  MET.at = met ? met.at : Infinity;
  MET.scute = -1;
  if (met) MET.part = met.part;
  return MET;
}

/** Which part of e a shot meets that is aimed at this `spot` (markOn) from (x, y), where there is no shot yet to ask. */
export function partAimedAt(enemy: GunTarget, worldX: number, worldY: number, spot: string) {
  if (!('facing' in enemy)) return 'shell';
  const def = ENEMIES[enemy.type];
  if (!MARKS[enemy.type]) return spot === 'weak' || (spot === 'soft' && SOFTEST[enemy.type].spot) ? 'weak' : 'shell';
  const dx = enemy.x - worldX, dy = enemy.y - worldY, front = -(Math.cos(enemy.facing) * dx + Math.sin(enemy.facing) * dy) / (Math.hypot(dx, dy) || 1);
  return partAt(def, front, MARKS[enemy.type][spot]);
}

/** Can a round of level `ap` aimed from (x, y) at this `spot` of e do anything to it as it stands now? */
export const getsThrough = (ap: number, enemy: Enemy, worldX: number, worldY: number, spot = 'soft') => !hitFactor(enemy, ap, partAimedAt(enemy, worldX, worldY, spot), false).bounce;

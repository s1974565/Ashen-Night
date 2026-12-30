// Where a shot meets a machine, and where whoever shoots at one aims.
import { ENEMIES, ENEMY_AI, PLAYER } from '../../config/index.js';
import { isShaped } from '../../models/figure.js';
import { aimAt } from './aims.js';
import { SOFTEST, hitFactor } from './armor.js';
import { scuteToward } from './scutes.js';
import { meetShape, placeOf, tornUnder } from './shapes.js';

const COS_WEAK = Math.cos(ENEMY_AI.weakArc);
const inBand = (band, f) => f >= band[0] && f <= band[1];

/**
 * Where to aim at a simple body, as shares of its height. body: for a gun that does not look for the weak spot (under a plate that ends above the ground, and beside the weak band), weak: the middle of that band, soft: for one that goes for the softest that shows from any side,
 * bulk: where there is the most of it, for a rocket, high: its upper part, over what hides the rest.
 */
const MARKS = Object.fromEntries(Object.entries(ENEMIES).filter(([, def]) => !isShaped(def)).map(([type, { plate, weak }]) => {
  const under = plate?.band[0] > 0, top = under ? plate.band[0] : 1, [lo, hi] = weak?.band ?? [top, top], body = lo >= top - hi ? Math.min(lo, top) / 2 : (hi + top) / 2, spot = weak ? (lo + hi) / 2 : body;
  return [type, { body, weak: spot, soft: SOFTEST[type].spot ? spot : under ? top / 2 : 0.5, bulk: 0.5, high: 0.8 }];
}));

const MARK = { x: 0, y: 0, up: 0, rim: 0 }; // markOn's answer (reused)

/**
 * Where to aim at e as it stands now from (x, y), or without that from anywhere, at its `spot` ('weak', 'body', 'soft', 'bulk' or 'high', as in MARKS): {x, y (from its middle), up (over the ground under it), rim (how far before that a level shot at a simple body ends; 0 of one with a shape, for a shot at a place within that meets it on its way)}. Of one with a shape it is a place where there is something to be met; its soft spot is the weak one
 * if that shows from all sides.
 */
export function markOn(e, spot, x, y) {
  const { type, z = 0 } = e, { height, radius } = ENEMIES[type];
  if (MARKS[type]) {
    MARK.x = MARK.y = 0;
    MARK.up = height * MARKS[type][spot];
    MARK.rim = radius;
  } else {
    placeOf(e, aimAt(e, spot === 'high' ? spot : spot === 'weak' || (spot === 'soft' && SOFTEST[type].spot) ? 'weak' : 'body', x, y), MARK);
    MARK.rim = 0;
  }
  MARK.up += z;
  return MARK;
}

/** Does the weak point of e show from (x, y)? */
function weakShows(e, x, y) {
  const { weak } = ENEMIES[e.type], dx = e.x - x, dy = e.y - y, along = (Math.cos(e.facing) * dx + Math.sin(e.facing) * dy) / (Math.hypot(dx, dy) || 1);
  return !!weak && (weak.side === 'any' || (weak.side === 'back' ? along : -along) > COS_WEAK);
}

/** Which spot of e somebody at (x, y) aims at who does not always go for the weak point: that, if `weak` and it shows, or the body. */
export const spotFrom = (e, x, y, weak) => (weak && weakShows(e, x, y) ? 'weak' : 'body');

const MET = { at: Infinity, part: 'shell', scute: -1 }; // meetAt's answer (reused)
const TOP = 0.8; // a weak band that reaches this far up holds what comes in from above as well

/** Which part of a simple body a shot meets: 'weak', 'soft' (what its plate leaves open) or 'shell'. front: cosine of the way from its middle to there against its front, frac: how high, a share of its height (undefined for unaimed fire), top: from above. */
function partAt({ weak, plate }, front, frac, top = false) {
  if (weak && frac !== undefined && (top ? weak.band[1] >= TOP : inBand(weak.band, frac)) && (weak.side === 'any' || (weak.side === 'back' ? -front : front) > COS_WEAK)) return 'weak';
  return !plate || (front > Math.cos(plate.arc) && (frac === undefined || (top ? plate.band[1] >= 1 : inBand(plate.band, frac)))) ? 'shell' : 'soft';
}

/** A shot meets the cylinder around e, `rim` wide and a little higher and deeper than it is (PLAYER.aim): how far along its way, or Infinity, and which part of a simple body. */
function meetBody(e, def, ox, oy, dx, dy, z, slope, rim) {
  const along = ox * dx + oy * dy, off2 = ox * ox + oy * oy - along * along;
  MET.at = Infinity;
  if (off2 >= rim * rim) return;
  const half = Math.sqrt(rim * rim - off2), out = along + half, aimed = z !== undefined;
  if (out < 0) return;
  let at = Math.max(0, along - half), top = false;
  if (aimed) {
    const lean = def.flying ? PLAYER.aim.flyerLean : PLAYER.aim.lean, up = z + slope * at, down = (def.height - z) / slope, below = (-lean - z) / slope;
    if (up > def.height && slope < 0 && down < out) (at = down), (top = true); // it comes down on its top
    else if (up < -lean && slope > 0 && below < out) at = below; // up into it from underneath
    else if (up < -lean || up > def.height + lean) return;
  }
  MET.at = at;
  const x = dx * at - ox, y = dy * at - oy, front = (Math.cos(e.facing) * x + Math.sin(e.facing) * y) / (Math.hypot(x, y) || 1);
  MET.part = isShaped(def) ? 'shell' : partAt(def, front, aimed ? (z + slope * at) / def.height : undefined, top);
  if (e.scutes) MET.scute = scuteToward(e, x, y);
}

/**
 * How far along its way a shot meets e (`at`, Infinity: nowhere before `max`), and what of it: `part` ('weak', 'soft', 'torn', 'shell'), `scute`: which plate of a nest stands before that, or -1. A large machine is met by the shape it is drawn with
 * (shapes.js), in a line; a simple body, and a plate that still stands around a nest, by the cylinder around it. (ox, oy): from the shot to the middle of e, (dx, dy): its way, a unit vector; z: its height over the foot of e now
 * (undefined for unaimed fire), slope: what it gains per unit, pad: its own radius.
 */
export function meetAt(e, ox, oy, dx, dy, z, slope, pad = 0, max = Infinity) {
  const def = ENEMIES[e.type], shaped = z !== undefined && isShaped(def);
  MET.scute = -1;
  if (!shaped || e.scutes) meetBody(e, def, ox, oy, dx, dy, z, slope, def.radius + pad);
  if (!shaped || (MET.scute >= 0 && MET.at < Infinity)) return MET;
  const met = meetShape(e, ox, oy, dx, dy, z, slope, max);
  MET.at = met ? met.at : Infinity;
  MET.scute = -1;
  if (met) MET.part = met.part;
  return MET;
}

/** Which part of its shell something meets that falls on e at (x, y) and goes off there. */
export const partUnder = (e, x, y) => (e.slabs && tornUnder(e, x - e.x, y - e.y) ? 'torn' : 'shell');

/** Which part of e a shot meets that is aimed at this `spot` (markOn) from (x, y), where there is no shot yet to ask. */
export function partAimedAt(e, x, y, spot) {
  const def = ENEMIES[e.type];
  if (!MARKS[e.type]) return spot === 'weak' || (spot === 'soft' && SOFTEST[e.type].spot) ? 'weak' : 'shell';
  const dx = e.x - x, dy = e.y - y, front = -(Math.cos(e.facing) * dx + Math.sin(e.facing) * dy) / (Math.hypot(dx, dy) || 1);
  return partAt(def, front, MARKS[e.type][spot]);
}

/** Can a round of level `ap` aimed from (x, y) at this `spot` of e do anything to it as it stands now? */
export const getsThrough = (ap, e, x, y, spot = 'soft') => !hitFactor(e, ap, partAimedAt(e, x, y, spot), false).bounce;

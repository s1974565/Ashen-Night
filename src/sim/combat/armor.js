// Penetration against armour (config/armor.js): what share of a blow gets through, and which part of a machine a shot meets.
import { ARMOR, ENEMIES, ENEMY_AI, STRIKE_RULES } from '../../config/index.js';

const COS_WEAK = Math.cos(ENEMY_AI.weakArc);
const HIT = { share: 1, crit: false, part: false, bounce: false }; // hitFactor's answer (reused)

const inBand = (band, f) => f >= band[0] && f <= band[1];

/** Share of its damage a blow of level `ap` does to armour of level `armor`: all, ARMOR.equal or none (always none through a screen, armorOf). */
export const penetration = (ap, armor) => (armor === Infinity ? 0 : ap > armor ? 1 : ap === armor ? ARMOR.equal : 0);

/** What a shell or part of level `armor` still counts for on e: nothing gets through a screen or a shield, a resonance field strips some levels off, and so do slabs a giant has lost. */
export const armorOf = (e, armor) => (e.screened || e.sheltered ? Infinity : Math.max(0, armor - e.shed - (e.bare > 0 ? STRIKE_RULES.bare.levels : 0)));

/** By type, for shooters who aim: the softest level a shot from any side can find, and where it is (share of the height). */
const SOFT = Object.fromEntries(Object.entries(ENEMIES).map(([type, { armor, plate, soft, weak }]) => {
  if (plate) return [type, { armor: soft, at: plate.band[0] > 0 ? plate.band[0] / 2 : 0.5 }];
  if (weak?.side === 'any' && weak.armor < armor) return [type, { armor: weak.armor, at: (weak.band[0] + weak.band[1]) / 2 }];
  return [type, { armor, at: 0.5 }];
}));

/** Where to aim at a machine of this type with a gun: a share of its height. */
export const softSpot = (type) => SOFT[type].at;

/** By type: the middle of the largest part of its height outside the weak point, below a plate that ends above the ground. */
const BODY = Object.fromEntries(Object.entries(ENEMIES).map(([type, { plate, weak }]) => {
  const top = plate?.band[0] > 0 ? plate.band[0] : 1, [lo, hi] = weak?.band ?? [top, top];
  return [type, lo >= top - hi ? Math.min(lo, top) / 2 : (hi + top) / 2];
}));

/** Does the weak point of e show from (x, y)? */
function weakShows(e, x, y) {
  const { weak } = ENEMIES[e.type], dx = e.x - x, dy = e.y - y, along = (Math.cos(e.facing) * dx + Math.sin(e.facing) * dy) / (Math.hypot(dx, dy) || 1);
  return !!weak && (weak.side === 'any' || (weak.side === 'back' ? along : -along) > COS_WEAK);
}

/** Where somebody at (x, y) who does not always go for the weak point aims at e (share of its height): at that, if `weak` and it shows, or at the body. */
export const aimSpot = (e, x, y, weak) => (weak && weakShows(e, x, y) ? (ENEMIES[e.type].weak.band[0] + ENEMIES[e.type].weak.band[1]) / 2 : BODY[e.type]);

/**
 * How far from the middle of a machine of this type a gun's round meets it at the height `at` (a share, its soft spot when left out): at the rim,
 * or over that at what stands there (`neck`).
 */
export function reachAt(type, at = SOFT[type].at) {
  const { radius, neck, hull } = ENEMIES[type];
  return neck && at > hull[1] ? radius * neck : radius;
}

/**
 * How far along its way a shot meets a body whose cylinder it enters: `along` to where it passes the middle, off2: the square of how far beside it
 * that is, z: its height above the foot now, slope: what it gains per unit, pad: its own radius. Over the rim of one with a `neck` it flies on until it is
 * level with the front of that, so that no round ends in the air before an eye. (Rockets go off at the rim.)
 */
export function contactAt({ radius, height, hull, neck }, along, off2, z, slope, pad = 0) {
  const rim = along - Math.sqrt((radius + pad) ** 2 - off2);
  if (!neck) return rim;
  const front = Math.max(rim, along - radius * neck - pad);
  return z + slope * Math.max(front, 0) > hull[1] * height ? front : rim;
}

/** Can a round of level `ap` aimed at the soft spot of e from (x, y) do anything to it as it stands now? */
export function getsThrough(ap, e, x, y) {
  const dx = e.x - x, dy = e.y - y, d = Math.hypot(dx, dy) || 1;
  return !hitFactor(e, ap, dx / d, dy / d, SOFT[e.type].at, false).bounce;
}

/** Can level `ap` do anything to e: a well aimed gun, or with `blast` an explosion or a field, which meets the whole shell? */
export const canHurt = (ap, e, blast = false) => ap >= armorOf(e, blast ? ENEMIES[e.type].armor : SOFT[e.type].armor);

/**
 * How a shot of level `ap` travelling along the unit vector (nx, ny) lands on `e`; `frac` is its height as a fraction of the
 * body, undefined for unaimed fire. Returns the shared {share (of its damage that gets through, × ARMOR.weak on a weak point),
 * crit (`mine`, the player's own on a weak point: seen and heard), part (an even match), bounce (nothing gets through)}.
 */
export function hitFactor(e, ap, nx, ny, frac, mine = true) {
  const def = ENEMIES[e.type], { weak, plate } = def;
  const along = Math.cos(e.facing) * nx + Math.sin(e.facing) * ny; // +1: from behind, -1: head-on
  const inWeak = !!weak && frac !== undefined && inBand(weak.band, frac)
    && (weak.side === 'any' || (weak.side === 'back' ? along : -along) > COS_WEAK);
  const onShell = !plate || (-along > Math.cos(plate.arc) && (frac === undefined || inBand(plate.band, frac)));
  const share = penetration(ap, armorOf(e, inWeak ? weak.armor : onShell ? def.armor : def.soft));
  HIT.bounce = share === 0;
  HIT.share = inWeak ? share * ARMOR.weak : share;
  HIT.crit = mine && inWeak && !HIT.bounce;
  HIT.part = share > 0 && share < 1;
  return HIT;
}

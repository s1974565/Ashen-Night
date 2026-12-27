// Penetration against armour (config/armor.js): what share of a blow gets through, and which part of a machine a shot meets.
import { ARMOR, ENEMIES, ENEMY_AI, STRIKE_RULES } from '../../config/index.js';

const COS_WEAK = Math.cos(ENEMY_AI.weakArc);
const HIT = { share: 1, mult: 1, crit: false, part: false, bounce: false }; // hitFactor's answer (reused)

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

/** Can a round of level `ap` aimed at the soft spot of e from (x, y) do anything to it as it stands now? */
export function getsThrough(ap, e, x, y) {
  const dx = e.x - x, dy = e.y - y, d = Math.hypot(dx, dy) || 1;
  return !hitFactor(e, ap, dx / d, dy / d, SOFT[e.type].at, false).bounce;
}

/** Can level `ap` do anything to e: a well aimed gun, or with `blast` an explosion or a field, which meets the whole shell? */
export const canHurt = (ap, e, blast = false) => ap >= armorOf(e, blast ? ENEMIES[e.type].armor : SOFT[e.type].armor);

/**
 * How a shot of level `ap` travelling along the unit vector (nx, ny) lands on `e`; `frac` is its height as a fraction of the
 * body, undefined for unaimed fire. Returns the shared {share (of its damage that gets through), crit (`mine`, the player's own,
 * on a weak point) with its mult, part (an even match), bounce (nothing gets through)}.
 */
export function hitFactor(e, ap, nx, ny, frac, mine = true) {
  const def = ENEMIES[e.type], { weak, plate } = def;
  const along = Math.cos(e.facing) * nx + Math.sin(e.facing) * ny; // +1: from behind, -1: head-on
  const inWeak = !!weak && frac !== undefined && inBand(weak.band, frac)
    && (weak.side === 'any' || (weak.side === 'back' ? along : -along) > COS_WEAK);
  const onShell = !plate || (-along > Math.cos(plate.arc) && (frac === undefined || inBand(plate.band, frac)));
  const share = penetration(ap, armorOf(e, inWeak ? weak.armor : onShell ? def.armor : def.soft));
  HIT.share = share;
  HIT.bounce = share === 0;
  HIT.crit = mine && inWeak && !HIT.bounce;
  HIT.mult = HIT.crit ? weak.mult : 1;
  HIT.part = share > 0 && share < 1;
  return HIT;
}

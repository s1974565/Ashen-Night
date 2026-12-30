// Penetration against armour (config/armor.js): what share of a blow gets through. Which part of a machine a shot meets: meet.js.
import { ARMOR, ENEMIES, GIANT, STRIKE_RULES } from '../../config/index.js';

const HIT = { share: 1, crit: false, part: false, bounce: false }; // hitFactor's answer (reused)

/** Share of its damage a blow of level `ap` does to armour of level `armor`: all, ARMOR.equal or none (always none through a screen, armorOf). */
export const penetration = (ap, armor) => (armor === Infinity ? 0 : ap > armor ? 1 : ap === armor ? ARMOR.equal : 0);

/** The level of this `part` of a machine: 'weak', 'soft' (what a plate leaves open), 'torn' (where a slab of a giant broke off) or 'shell'. */
export function levelOf(type, part) {
  const { armor, soft, weak } = ENEMIES[type];
  return part === 'weak' ? weak.armor : part === 'soft' ? soft : part === 'torn' ? GIANT.slabs.torn : armor;
}

/** What a shell or part of level `armor` still counts for on e: nothing gets through a screen or a shield, an EMP strips one off. */
export const armorOf = (e, armor) => (e.screened || e.sheltered ? Infinity : Math.max(0, armor - (e.bare > 0 ? STRIKE_RULES.bare.levels : 0)));

/** By type, for shooters who aim: the softest level a shot from any side can find, and whether that is its weak spot (`spot`). */
export const SOFTEST = Object.fromEntries(Object.entries(ENEMIES).map(([type, { armor, plate, soft, weak }]) => {
  const spot = !plate && weak?.side === 'any' && weak.armor < armor;
  return [type, { armor: plate ? soft : spot ? weak.armor : armor, spot }];
}));

/** Can level `ap` do anything to e: a well aimed gun, or with `blast` an explosion or a field, which meets the whole shell? */
export const canHurt = (ap, e, blast = false) => ap >= armorOf(e, blast ? ENEMIES[e.type].armor : SOFTEST[e.type].armor);

/**
 * How a shot of level `ap` lands on this `part` of e (meetAt). Returns the shared {share (of its damage that gets through, × ARMOR.weak on a weak point), crit (`mine`, the player's own on a weak point: seen and heard),
 * part (an even match), bounce (nothing gets through)}.
 */
export function hitFactor(e, ap, part, mine = true) {
  const inWeak = part === 'weak', share = penetration(ap, armorOf(e, levelOf(e.type, part)));
  HIT.bounce = share === 0;
  HIT.share = inWeak ? share * ARMOR.weak : share;
  HIT.crit = mine && inWeak && !HIT.bounce;
  HIT.part = share > 0 && share < 1;
  return HIT;
}

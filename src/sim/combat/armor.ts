import type { EnemyType, Enemy, GunTarget } from '../types.ts';
// Penetration against armour (config/combat/armor.ts): what share of a blow gets through. Which part of a machine a shot meets: meet.ts.
import { ARMOR, ENEMIES, GIANT, STRIKE_RULES } from '../../config/index.ts';

const HIT = { share: 1, crit: false, part: false, bounce: false }; // hitFactor's answer (reused)

/** Share of its damage a blow of level `ap` does to armour of level `armor`: all, ARMOR.equal or none (always none through a screen, armorOf). */
export const penetration = (ap: number, armor: number) => (armor === Infinity ? 0 : ap > armor ? 1 : ap === armor ? ARMOR.equal : 0);

/** Blasts and fields use the shell level unless a specific part was hit. */
export function levelOf(type: EnemyType, part?: string) {
  const def = ENEMIES[type];
  if (part === 'weak') return def.weak!.armor;
  if (part === 'soft') return def.soft!;
  if (part === 'flank') return def.flank!.armor;
  if (part === 'torn') return GIANT.slabs.torn;
  return def.armor;
}

/** What a shell or part of level `armor` still counts for on e: nothing gets through a screen or a shield, an EMP strips one off. */
export const armorOf = (enemy: GunTarget, armor: number) => (enemy.screened || enemy.sheltered ? Infinity : Math.max(0, armor - (enemy.bare > 0 ? STRIKE_RULES.bare.levels : 0)));

/** By type, for shooters who aim: the softest level a shot from any side can find, and whether that is its weak spot (`spot`). */
export const SOFTEST = Object.fromEntries(Object.entries(ENEMIES).map(([type, { armor, plate, soft, weak }]) => {
  const spot = !plate && weak?.side === 'any' && weak.armor < armor;
  return [type, { armor: plate ? soft! : spot ? weak.armor : armor, spot }];
}));

/** Can level `ap` do anything to e: a well aimed gun, or with `blast` an explosion or a field, which meets the whole shell? */
export const canHurt = (ap: number, enemy: Enemy, blast = false) => ap >= armorOf(enemy, blast ? ENEMIES[enemy.type].armor : SOFTEST[enemy.type].armor);

/**
 * How a shot of level `ap` lands on this `part` of e (meetAt). Returns the shared {share (of its damage that gets through, × ARMOR.weak on a weak point), crit (`mine`, the player's own on a weak point: seen and heard),
 * part (an even match), bounce (nothing gets through)}.
 */
export function hitFactor(enemy: GunTarget, ap: number, part: string, mine = true) {
  const inWeak = part === 'weak', share = penetration(ap, armorOf(enemy, levelOf(enemy.type, part)));
  HIT.bounce = share === 0;
  HIT.share = inWeak ? share * ARMOR.weak : share;
  HIT.crit = mine && inWeak && !HIT.bounce;
  HIT.part = share > 0 && share < 1;
  return HIT;
}

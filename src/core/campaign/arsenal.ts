// The strikes and rockets as one player has them: every upgrade makes a strike more of what it already is (STRIKE_GROWTH).
import type { StrikeByKind } from '../../config/index.ts';
import { PLAYER, STRIKES, STRIKE_GROWTH, STRIKE_LEVELS, UPGRADES } from '../../config/index.ts';

/** How far a strike can be upgraded. */
export const TOP_LEVEL = STRIKE_LEVELS.costs.length;

/** A strike's definition at an upgrade level. */
export function strikeAt(id: string, level = 0) {
  const growth = STRIKE_GROWTH[id];
  return level && growth ? growth.at(Math.min(level, TOP_LEVEL)) : STRIKES[id];
}

type ArsenalStrike = StrikeByKind[keyof StrikeByKind];

/** Upgrades change the numbers of each strike while retaining its kind. */
export function createArsenal(levels: Record<string, number> = {}): Record<string, ArsenalStrike> {
  return Object.fromEntries(Object.keys(STRIKES).map((id) => [id, strikeAt(id, levels[id])]));
}

/** Seconds between two salvos of the mech's rockets at an upgrade level; undefined past the last one. */
export const rocketReload = (level = 0) => [PLAYER.mech.rockets.cooldown, ...UPGRADES.rockets.reload][level];

// The strikes and rockets as one player has them: every upgrade makes a strike more of what it already is (STRIKE_GROWTH).
import { PLAYER, STRIKES, STRIKE_GROWTH, STRIKE_LEVELS, UPGRADES } from '../config/index.js';

/** How far a strike can be upgraded. */
export const TOP_LEVEL = STRIKE_LEVELS.costs.length;

/** A strike's definition at an upgrade level. */
export function strikeAt(id, level = 0) {
  const def = STRIKES[id], growth = STRIKE_GROWTH[id];
  return level && growth ? { ...def, ...growth.at(def, Math.min(level, TOP_LEVEL)) } : def;
}

/** Every strike's definition at its level: {id: def}. */
export const createArsenal = (levels = {}) => Object.fromEntries(Object.keys(STRIKES).map((id) => [id, strikeAt(id, levels[id])]));

/** Seconds between two salvos of the mech's rockets at an upgrade level; undefined past the last one. */
export const rocketReload = (level = 0) => [PLAYER.mech.rockets.cooldown, ...UPGRADES.rockets.reload][level];

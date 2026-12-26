// The strikes as one player has them: every upgrade makes a strike more of what it already is (STRIKE_GROWTH).
import { STRIKES, STRIKE_GROWTH, STRIKE_LEVELS } from '../config/index.js';

/** How far a strike can be upgraded. */
export const TOP_LEVEL = STRIKE_LEVELS.costs.length;

/** A strike's definition at an upgrade level. */
export function strikeAt(id, level = 0) {
  const def = STRIKES[id], growth = STRIKE_GROWTH[id];
  return level && growth ? { ...def, ...growth.at(def, Math.min(level, TOP_LEVEL)) } : def;
}

/** Every strike's definition at its level: {id: def}. */
export const createArsenal = (levels = {}) => Object.fromEntries(Object.keys(STRIKES).map((id) => [id, strikeAt(id, levels[id])]));

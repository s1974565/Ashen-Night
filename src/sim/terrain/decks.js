// The service bridge over a flood door is ground one walks on (DEFENCE.barrage), too narrow for the cells of the height grid.
// The paving that joins it to the hills is ground whatever becomes of the bridge.
// map.decks: [{x, y, rot, half (as its door), top (its height), whole (does it still stand?)}], null on maps without one.
import { DEFENCE } from '../../config/index.js';
import { alongGate, behindGate } from '../../core/gate.js';

const { deck: [FRONT, BACK] } = DEFENCE.barrage, PAVED = [6, 30]; // [from, to] beside the opening: over the cells of the grid that still fall off to the river

/** The bridge at (x, y), or the paving beside it, or null. */
export function deckOver(decks, x, y) {
  for (const d of decks) {
    if (Math.abs(x - d.x) + Math.abs(y - d.y) > d.far) continue;
    const v = behindGate(d, x, y), u = Math.abs(alongGate(d, x, y)) - d.half;
    if (v >= FRONT && v <= BACK && u <= PAVED[1] && (d.whole || u >= PAVED[0])) return d;
  }
  return null;
}

/** The bridge over door `s` of the player's side. */
export const deckOf = (map, s) => map.decks.find((d) => d.x === s.x && d.y === s.y);

export const makeDeck = ({ x, y, rot, half }, top) => ({ x, y, rot, half, top, whole: true, far: (half + PAVED[1] + BACK) * 1.5 });

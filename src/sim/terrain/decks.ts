import type { Point } from '../../core/math.ts';
import type { Deck, GameMap } from './types.ts';
// The service bridge over a flood door is ground one walks on (DEFENCE.barrage), too narrow for the cells of the height grid.
// The paving that joins it to the hills is ground whatever becomes of the bridge.
// map.decks: [{x, y, rot, half (as its door), top (its height), whole (does it still stand?)}], null on maps without one.
import { DEFENCE } from '../../config/index.ts';
import { alongGate, behindGate } from '../../core/world/gate.ts';

const { deck: [FRONT, BACK] } = DEFENCE.barrage, PAVED = [6, 30]; // [from, to] beside the opening: over the cells of the grid that still fall off to the river

/** The bridge at (x, y), or the paving beside it, or null. */
export function deckOver(decks: Deck[], positionX: number, positionY: number) {
  for (const deck of decks) {
    if (Math.abs(positionX - deck.x) + Math.abs(positionY - deck.y) > deck.far) continue;
    const offsetY = behindGate(deck, positionX, positionY), offsetX = Math.abs(alongGate(deck, positionX, positionY)) - deck.half;
    if (offsetY >= FRONT && offsetY <= BACK && offsetX <= PAVED[1] && (deck.whole || offsetX >= PAVED[0])) return deck;
  }
  return null;
}

/** The bridge over door `s` of the player's side. */
export const deckOf = (map: GameMap, point: Point) => map.decks?.find((deck) => deck.x === point.x && deck.y === point.y);

export const makeDeck = (
  { x: positionX, y: positionY, rot, half }: Pick<Deck, "x" | "y" | "rot" | "half">, top: number
) => ({ x: positionX, y: positionY, rot, half, top, whole: true, far: (half + PAVED[1] + BACK) * 1.5 });

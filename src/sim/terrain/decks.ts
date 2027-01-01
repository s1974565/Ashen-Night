import type { Point } from '../../core/math.ts';
import type { Deck, GameMap } from './types.ts';
// The service bridge over a flood door is ground one walks on (DEFENCE.barrage), too narrow for the cells of the height grid.
// Both firing wings stay up even when the bridge is gone.
// map.decks: [{x, y, rot, half (as its door), top (its height), whole (does it still stand?)}], null on maps without one.
import { DEFENCE } from '../../config/index.ts';
import { alongGate, behindGate, onWing } from '../../core/world/gate.ts';
import { boxSpan } from './obstacles.ts';

const { deck: [FRONT, BACK], wing, hill, leafDrop } = DEFENCE.barrage;
const wingHalf = (hill.wide - wing.from) / 2;

/** The bridge or either wing at (x, y), or null. */
export function deckOver(decks: Deck[], positionX: number, positionY: number) {
  for (const deck of decks) {
    if (Math.abs(positionX - deck.x) + Math.abs(positionY - deck.y) > deck.far) continue;
    const offsetY = behindGate(deck, positionX, positionY), offsetX = Math.abs(alongGate(deck, positionX, positionY)) - deck.half;
    if ((deck.whole && offsetY >= FRONT && offsetY <= BACK && offsetX <= wing.from) || onWing(offsetX, offsetY)) return deck;
  }
  return null;
}

/** The bridge over door `s` of the player's side. */
export const deckOf = (map: GameMap, point: Point) => map.decks?.find((deck) => deck.x === point.x && deck.y === point.y);

/** First contact with one level of the gate, including a descent through its top. */
function entry(u: number, v: number, du: number, dv: number, half: number, front: number, back: number, z: number, dz: number, top: number, cut = 0) {
  const span = boxSpan(u, v - (front + back) / 2, du, dv, half, (back - front) / 2);
  if (!span) return Infinity;
  let [from, to] = span;
  if (cut) {
    // A square turned 45 degrees about the rear edge clips just the two front corners.
    const reach = half + back - front - cut;
    const bevel = boxSpan(u + (v - back), u - (v - back), du + dv, du - dv, reach, reach);
    if (!bevel) return Infinity;
    from = Math.max(from, bevel[0]);
    to = Math.min(to, bevel[1]);
    if (from > to) return Infinity;
  }
  if (z + dz * from <= top) return from;
  return z + dz * to <= top ? (top - z) / dz : Infinity;
}

/** First fraction of a shot inside a wing, the bridge or the lower steel leaf in front of it. */
export function gateEntry(decks: Deck[], x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
  const front = -DEFENCE.gate.thick;
  let first = Infinity;
  for (const gate of decks) {
    if (Math.min(z0, z1) > gate.top) continue;
    const v = behindGate(gate, x0, y0), end = behindGate(gate, x1, y1);
    if (Math.max(v, end) < -wing.front || Math.min(v, end) > hill.crest) continue;
    const u = alongGate(gate, x0, y0), last = alongGate(gate, x1, y1);
    const du = last - u, dv = end - v, dz = z1 - z0, edge = gate.half + wing.from;
    if (gate.whole) first = Math.min(first,
      entry(u, v, du, dv, edge, FRONT, BACK, z0, dz, gate.top),
      entry(u, v, du, dv, gate.half, front, FRONT, z0, dz, gate.top - leafDrop)
    );
    if (Math.max(u, last) >= edge) first = Math.min(first, entry(u - edge - wingHalf, v, du, dv, wingHalf, -wing.front, hill.crest, z0, dz, gate.top, wing.cut));
    if (Math.min(u, last) <= -edge) first = Math.min(first, entry(u + edge + wingHalf, v, du, dv, wingHalf, -wing.front, hill.crest, z0, dz, gate.top, wing.cut));
  }
  return first;
}

export const makeDeck = (
  { x: positionX, y: positionY, rot, half }: Pick<Deck, "x" | "y" | "rot" | "half">, top: number
) => ({ x: positionX, y: positionY, rot, half, top, whole: true, far: Math.SQRT2 * Math.hypot(half + hill.wide, Math.max(wing.front, hill.crest)) });

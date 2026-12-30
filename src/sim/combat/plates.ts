import type { SentryDef, Sentry, World } from '../types.ts';
import type { Point } from '../../core/math.ts';
// The plates of armour around a mounted gun (`plates` of its def: {n, over (rad they stand along, half of them to either side), share}). They turn with it and leave PLATE_GAP open before its barrels.
// They have `share` of its hull between them, and nothing gets at
// the gun while one of them stands: a blow falls on the one that faces where it came from, what is left of it on the next one round. A plate whose hull is gone falls off and is gone for good.
// sentry.plates: [{a (rad off its barrels), hp}], from the left one that is farthest back round to the right, sentry.plateHp: the hull of a whole one. Event: gunPlate {id, x, y, up, kind, i, a, patched, left (that still stand)}.
import { PLATE_GAP } from '../../config/index.ts';
import { angleDiff } from '../../core/math.ts';

/** {hp, maxHp (of the gun itself), plates, plateHp} for a gun of `hp` hull in all. */
export function platesFor({ plates }: SentryDef, hp: number) {
  if (!plates || !(hp < Infinity)) return { hp, maxHp: hp, plates: [], plateHp: 0 };
  const { n: count, over, share } = plates, plateHp = (hp * share) / count, own = hp * (1 - share);
  return { hp: own, maxHp: own, plateHp, plates: Array.from({ length: count }, (_, index) => {
    const angle = ((index + 0.5) / count - 0.5) * over;
    return { a: angle + (Math.sign(angle) * PLATE_GAP) / 2, hp: plateHp };
  }) };
}

/** What is left of it and what it has whole, its plates among it: {hp, maxHp}. */
export const hullOf = ({ hp, maxHp, plates, plateHp }: Sentry) => ({ hp: plates.reduce((sum, plate) => sum + plate.hp, hp), maxHp: maxHp + plates.length * plateHp });

/** The one that still stands and faces (x, y) most, or null. */
function facing(sentry: Sentry, worldX: number, worldY: number) {
  const angle = Math.atan2(worldY - sentry.y, worldX - sentry.x) - sentry.aim;
  let best = null;
  for (const plate of sentry.plates) if (plate.hp > 0 && (!best || Math.abs(angleDiff(plate.a, angle)) < Math.abs(angleDiff(best.a, angle)))) best = plate;
  return best;
}

/** A blow of `amount` from (x, y): returns what gets past the plates. */
export function meetPlates(world: World, sentry: Sentry, amount: number, { x: worldX, y: worldY }: Point) {
  for (let plate = facing(sentry, worldX, worldY); plate && amount > 0; plate = facing(sentry, worldX, worldY)) {
    const taken = Math.min(amount, plate.hp);
    plate.hp -= taken;
    amount -= taken;
    if (plate.hp > 0) break;
    world.events.emit(
      'gunPlate',
      { id: sentry.id, x: sentry.x, y: sentry.y, up: sentry.up, kind: sentry.kind, i: sentry.plates.indexOf(plate), a: sentry.aim + plate.a, patched: sentry.patched, left: sentry.plates.filter((otherPlate) => otherPlate.hp > 0).length }
    );
  }
  return amount;
}

/** Those that still stand are mended by `share` of a whole one. */
export function mendPlates({ plates, plateHp }: Sentry, share: number) {
  for (const plate of plates) if (plate.hp > 0) plate.hp = Math.min(plateHp, plate.hp + plateHp * share);
}

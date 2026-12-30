// The plates of armour around a mounted gun (`plates` of its def: {n, over (rad they stand along, half of them to either side), share}). They turn with it and leave PLATE_GAP open before its barrels.
// They have `share` of its hull between them, and nothing gets at
// the gun while one of them stands: a blow falls on the one that faces where it came from, what is left of it on the next one round. A plate whose hull is gone falls off and is gone for good.
// sentry.plates: [{a (rad off its barrels), hp}], from the left one that is farthest back round to the right, sentry.plateHp: the hull of a whole one. Event: gunPlate {id, x, y, up, kind, i, a, patched, left (that still stand)}.
import { PLATE_GAP } from '../../config/index.js';
import { angleDiff } from '../../core/math.js';

/** {hp, maxHp (of the gun itself), plates, plateHp} for a gun of `hp` hull in all. */
export function platesFor({ plates }, hp) {
  if (!plates || !(hp < Infinity)) return { hp, maxHp: hp, plates: [], plateHp: 0 };
  const { n, over, share } = plates, plateHp = (hp * share) / n, own = hp * (1 - share);
  return { hp: own, maxHp: own, plateHp, plates: Array.from({ length: n }, (_, i) => {
    const a = ((i + 0.5) / n - 0.5) * over;
    return { a: a + (Math.sign(a) * PLATE_GAP) / 2, hp: plateHp };
  }) };
}

/** What is left of it and what it has whole, its plates among it: {hp, maxHp}. */
export const hullOf = ({ hp, maxHp, plates, plateHp }) => ({ hp: plates.reduce((sum, p) => sum + p.hp, hp), maxHp: maxHp + plates.length * plateHp });

/** The one that still stands and faces (x, y) most, or null. */
function facing(s, x, y) {
  const a = Math.atan2(y - s.y, x - s.x) - s.aim;
  let best = null;
  for (const p of s.plates) if (p.hp > 0 && (!best || Math.abs(angleDiff(p.a, a)) < Math.abs(angleDiff(best.a, a)))) best = p;
  return best;
}

/** A blow of `amount` from (x, y): returns what gets past the plates. */
export function meetPlates(world, s, amount, { x, y }) {
  for (let p = facing(s, x, y); p && amount > 0; p = facing(s, x, y)) {
    const taken = Math.min(amount, p.hp);
    p.hp -= taken;
    amount -= taken;
    if (p.hp > 0) break;
    world.events.emit('gunPlate', { id: s.id, x: s.x, y: s.y, up: s.up, kind: s.kind, i: s.plates.indexOf(p), a: s.aim + p.a, patched: s.patched, left: s.plates.filter((q) => q.hp > 0).length });
  }
  return amount;
}

/** Those that still stand are mended by `share` of a whole one. */
export function mendPlates({ plates, plateHp }, share) {
  for (const p of plates) if (p.hp > 0) p.hp = Math.min(plateHp, p.hp + plateHp * share);
}

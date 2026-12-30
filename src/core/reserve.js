// What the ship adds to the machines that came back from the breakthrough, so that the last night does not begin with fewer than FINALE.returned.reserve (sim/director/returned.js; shown before the night by story/consequences.js).
import { FINALE } from '../config/index.js';

const { order, carried, reserve: LEAST } = FINALE.returned, KINDS = order.filter((type) => type !== carried);
const sum = (force) => KINDS.reduce((n, type) => n + (force[type] ?? 0), 0);

/** Did fewer come back than the night begins with? The tank does not count. */
export const isShort = (back) => sum(back) < sum(LEAST);

/** Counted at the usual number, as the story keeps them. {type: n} that the ship adds to those that came `back` {type: n}: up to as many machines as LEAST has, of the kinds that are missing, the big ones first, and a tank where there is none. */
export function reserveFor(back) {
  const force = back[carried] ? {} : { [carried]: LEAST[carried] };
  let short = sum(LEAST) - sum(back);
  for (const type of KINDS) {
    const n = Math.min(short, LEAST[type] - (back[type] ?? 0));
    if (n <= 0) continue;
    force[type] = n;
    short -= n;
  }
  return force;
}

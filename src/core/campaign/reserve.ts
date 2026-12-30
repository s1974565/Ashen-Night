// What the ship adds to the machines that came back from the breakthrough, so that the last night does not begin with fewer than FINALE.returned.reserve (sim/director/returned.ts; shown before the night by story/consequences.ts).
import { FINALE } from '../../config/index.ts';

const { order, carried, reserve: minimum } = FINALE.returned, KINDS = order.filter((type) => type !== carried);
const LEAST: Record<string, number> = minimum;
const sum = (force: Record<string, number>) => KINDS.reduce((count, type) => count + (force[type] ?? 0), 0);

/** Did fewer come back than the night begins with? The tank does not count. */
export const isShort = (back: Record<string, number>) => sum(back) < sum(LEAST);

/** Counted at the usual number, as the story keeps them. {type: n} that the ship adds to those that came `back` {type: n}: up to as many machines as LEAST has, of the kinds that are missing, the big ones first, and a tank where there is none. */
export function reserveFor(back: Record<string, number>) {
  const force: Record<string, number> = back[carried] ? {} : { [carried]: LEAST[carried] };
  let short = sum(LEAST) - sum(back);
  for (const type of KINDS) {
    const count = Math.min(short, LEAST[type] - (back[type] ?? 0));
    if (count <= 0) continue;
    force[type] = count;
    short -= count;
  }
  return force;
}

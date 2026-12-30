// What comes at the convoy (CONVOY.stages): out of the bases that stand beside the stretch it is on (CONVOY.bases), and a little out of the open country. The fewer of them stand, the less that is.
import { CONVOY } from '../../../config/index.js';
import { clamp, lerp } from '../../../core/math.js';

const C = CONVOY;

/** The bases that still feed the stretch the column is on. */
const feeding = (c) => c.camps[c.leg].filter((b) => b.state !== 'done');

/** Once a night the radio hears of it. */
function tell(world, c, key, event, payload) {
  if (c.told.has(key)) return;
  c.told.add(key);
  world.events.emit(event, payload);
}

/** The swarm comes out of the bases that stand along the stretch, and out of the open country to one side of the column by turns. */
export function tendHeads(world, c, dt) {
  if (!c.camps.length) c.camps = C.stages.map((_, leg) => world.bases.filter((_, i) => C.bases[i].feeds.includes(leg)));
  c.turnT -= dt;
  if (c.turnT <= 0) {
    c.turnT = C.wild.turn;
    c.side = -c.side;
  }
  const { x, y, hx, hy } = c.mid, { w, h } = world.arena, { off, ahead, edge } = C.wild, bases = feeding(c), out = off * c.side;
  world.heads = [...bases.map((b) => [b.x, b.y]), [clamp(x + hx * ahead - hy * out, edge, w - edge), clamp(y + hy * ahead + hx * out, edge, h - edge)]];
  const [first] = bases, [any] = c.camps[c.leg];
  if (!first) tell(world, c, c.leg, 'legQuiet', { leg: c.leg, x: any.x, y: any.y });
  else if (c.t > C.told) tell(world, c, 'base', 'roadBase', { x: first.x, y: first.y, name: first.name });
}

/** What comes now: {rate, size, mix, assault, big} by how many of the bases along the stretch stand, or null. On the road that is first what a block that fell early still owes. */
export function convoyStage({ convoy: c }) {
  if (c.phase === 'ready' || c.lull > 0 || !c.camps.length) return null;
  const stage = C.stages[c.leg][c.phase] ?? C.stages[c.leg].drive, left = feeding(c).length, k = lerp(C.alone, 1, left / c.camps[c.leg].length);
  const assault = (c.phase === 'drive' && c.owed[0]) || stage.assault;
  return { ...stage, rate: stage.rate * k, assault: left && assault ? { ...assault, count: assault.count * k } : null, big: left ? stage.big : null };
}

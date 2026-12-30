import type { EventPayloads, World } from '../../types.ts';
import type { Convoy, Wave } from '../types.ts';
// What comes at the convoy (CONVOY.stages): out of the bases that stand beside the stretch it is on (CONVOY.bases), and a little out of the open country. The fewer of them stand, the less that is.
import { CONVOY } from '../../../config/index.ts';
import { clamp, lerp } from '../../../core/math.ts';

/** The bases that still feed the stretch the column is on. */
const feeding = (convoy: Convoy) => convoy.camps[convoy.leg].filter((base) => base.state !== 'done');

/** Once a night the radio hears of it. */
function tell(world: World, convoy: Convoy, key: string | number, event: "legQuiet" | "roadBase", payload: EventPayloads["legQuiet" | "roadBase"]) {
  if (convoy.told.has(key)) return;
  convoy.told.add(key);
  world.events.emit(event, payload);
}

/** The swarm comes out of the bases that stand along the stretch, and out of the open country to one side of the column by turns. */
export function tendHeads(world: World, convoy: Convoy, deltaTime: number) {
  if (!convoy.camps.length) convoy.camps = CONVOY.stages.map((_, leg) => world.bases.filter((_, index) => CONVOY.bases[index].feeds.includes(leg)));
  convoy.turnT -= deltaTime;
  if (convoy.turnT <= 0) {
    convoy.turnT = CONVOY.wild.turn;
    convoy.side = -convoy.side;
  }
  const { x: positionX, y: positionY, hx, hy } = convoy.mid!, { w: width, h: height } = world.arena, { off, ahead, edge } = CONVOY.wild, bases = feeding(convoy), out = off * convoy.side;
  world.heads = [
    ...bases.map((base): [number, number] => [base.x, base.y]),
    [clamp(positionX + hx * ahead - hy * out, edge, width - edge), clamp(positionY + hy * ahead + hx * out, edge, height - edge)]
  ];
  const [first] = bases, [camp] = convoy.camps[convoy.leg];
  if (!first) tell(world, convoy, convoy.leg, 'legQuiet', { leg: convoy.leg, x: camp.x, y: camp.y });
  else if (convoy.t > CONVOY.told) tell(world, convoy, 'base', 'roadBase', { x: first.x, y: first.y, name: first.name });
}

/** What comes now: {rate, size, mix, assault, big} by how many of the bases along the stretch stand, or null. On the road that is first what a block that fell early still owes. */
export function convoyStage(world: World) {
  const convoy = world.convoy!;
  if (convoy.phase === 'ready' || convoy.lull > 0 || !convoy.camps.length) return null;
  const stage = (CONVOY.stages[convoy.leg] as Record<string, Wave>)[convoy.phase] ?? CONVOY.stages[convoy.leg].drive, left = feeding(convoy).length, slot = lerp(CONVOY.alone, 1, left / convoy.camps[convoy.leg].length);
  const assault = (convoy.phase === 'drive' && convoy.owed[0]) || stage.assault;
  return { ...stage, rate: stage.rate * slot, assault: left && assault ? { ...assault, count: assault.count * slot } : null, big: left ? stage.big : null };
}

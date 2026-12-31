import type { EventPayloads, World } from '../../types.ts';
import type { Convoy } from '../types.ts';
import { CONVOY } from '../../../config/index.ts';
import { clamp } from '../../../core/math.ts';

/** The bases that still feed the stretch the column is on. */
const feeding = (convoy: Convoy) => convoy.camps[convoy.leg].filter((base) => base.state !== 'done');

/** Once a night the radio hears of it. */
function tell(world: World, convoy: Convoy, key: string | number, event: "legQuiet" | "roadBase", payload: EventPayloads["legQuiet" | "roadBase"]) {
  if (convoy.told.has(key)) return;
  convoy.told.add(key);
  world.events.emit(event, payload);
}

/** Keep the same coordinate pairs through warning, release and any wait for room on the field. */
function moveFlanks(world: World, convoy: Convoy, final: boolean) {
  const { flanks } = convoy, { x, y, hx, hy } = convoy.mid!;
  const { w, h } = world.arena, edge = final ? CONVOY.horde.edge : CONVOY.wild.edge;
  function move(index: number, along: number, across: number) {
    const point = flanks[index] ??= [0, 0];
    point[0] = clamp(x + hx * along - hy * across, edge, w - edge);
    point[1] = clamp(y + hy * along + hx * across, edge, h - edge);
  }
  if (final) {
    const { along, off } = CONVOY.horde;
    move(0, along, -off);
    move(1, -along, off);
    move(2, along, off);
    move(3, -along, -off);
  } else {
    const { ahead, off } = CONVOY.wild;
    move(0, ahead, -off);
    move(1, ahead, off);
  }
}

/** Only the background packs use roadside bases and the alternating side. */
export function tendHeads(world: World, convoy: Convoy, deltaTime: number, final: boolean) {
  moveFlanks(world, convoy, final);
  if (!convoy.camps.length) convoy.camps = Array.from({ length: convoy.blocks.length + 1 }, (_, leg) => world.bases.filter((_, index) => CONVOY.bases[index].feeds.includes(leg)));
  convoy.turnT -= deltaTime;
  if (convoy.turnT <= 0) {
    convoy.turnT = CONVOY.wild.turn;
    convoy.side = -convoy.side;
  }
  const bases = feeding(convoy);
  world.heads = [...bases.map((base): [number, number] => [base.x, base.y]), convoy.flanks[convoy.side < 0 ? 0 : 1]];
  const [first] = bases, [camp] = convoy.camps[convoy.leg];
  if (!first) tell(world, convoy, convoy.leg, 'legQuiet', { leg: convoy.leg, x: camp.x, y: camp.y });
  else if (convoy.t > CONVOY.told) tell(world, convoy, 'base', 'roadBase', { x: first.x, y: first.y, name: first.name });
}

export function convoyStage(world: World) {
  const convoy = world.convoy!;
  if (world.horde || convoy.over || convoy.phase === 'ready' || !convoy.camps.length) return null;
  return CONVOY.stages[convoy.leg]?.[convoy.phase === 'halt' ? 'halt' : 'drive'] ?? null;
}

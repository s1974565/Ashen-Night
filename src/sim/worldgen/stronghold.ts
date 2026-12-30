import type { Context } from './types.ts';
// The pass that the swarm has closed with walls (BREACH): per line a wall of rock with its gates and rock between the ways that lead to them, and around the gates what it has
// grown over the way in, and cover for whoever attacks them. (The gates that people hold: doors.ts.)
// Leaves map.anchors.lines [{gates: [[x, y]], heads: [[x, y]]}].
import { campAt } from '../../config/missions/breach.ts';
import { STRONGHOLD } from '../../config/world/worldgen.ts';
import { keepClear } from './context.ts';
import { cliff, cliffRow } from './cliffs.ts';
import { doors } from './doors.ts';
import { arch } from './hive.ts';
import { place, strew } from './place.ts';
import { growthAt } from './growth.ts';
import { lineOf } from './settlements/common.ts';
import { pave } from './surface.ts';

const OUTSIDE = 300; // the walls run on this far past the arena
const anywhere = { forbid: 0, gap: 0 }, ROCK = { jitter: STRONGHOLD.jitter, fixed: true };

/** Rock from one gate to the next, its last cliffs right beside the opening. */
function wall(context: Context, positionY: number, gates: {x:number}[], half: number) {
  const edge = half + STRONGHOLD.cliffR[1] * 0.9;
  let x0 = -OUTSIDE;
  for (const x1 of [...gates.map((group) => group.x), context.w + OUTSIDE + edge]) {
    const to = x1 - edge;
    cliffRow(context, [[x0, positionY], [to, positionY]], STRONGHOLD.cliffR, ROCK);
    cliff(context, to, positionY, STRONGHOLD.cliffR[1], context.groupSeq, true); // a row ends wherever its last step falls: close the rest
    x0 = x1 + edge;
  }
}

/** Around a gate of the swarm's: trodden ground, arches over the way in and out, low rows of plates to hide behind. */
function approach(context: Context, positionX: number, positionY: number, half: number) {
  const group = context.groupSeq++, { cover, litter, arches } = STRONGHOLD.approach;
  pave(context, positionX, positionY, 0, half, 300, 0, 'ash');
  for (const [dx, dy, len] of cover) lineOf(context, 'scutes', positionX + dx - len / 2, positionY + dy, positionX + dx + len / 2, positionY + dy, { seg: 60, group, place: anywhere });
  // no rib stands in the way of another gate
  const free = (rx: number, ry: number) => !context.anchors.lines!.some((line) => line.gates.some(([gx, gy]) => Math.abs(gx - rx) < STRONGHOLD.way && Math.abs(gy - ry) < arches.apart));
  for (const dy of arches.at) if (growthAt(context, positionX, positionY + dy) >= arches.least && free(positionX - arches.off, positionY + dy) && free(positionX + arches.off, positionY + dy)) arch(context, positionX, positionY + dy, arches.off);
  strew(
    context,
    growthAt(context, positionX, positionY + 380) < arches.least ? ['rubble', 'tire', 'debris', 'skeleton'] : ['husk', 'resin', 'root', 'skeleton'],
    litter, positionX, positionY + 380, 260, 160
  );
}

/** The barricades a camp around (x, y) is given once it is pitched (sim/director/breach.ts): until then they wait, out of everybody's way. */
function barricades(context: Context, positionX: number, positionY: number, runs: number[][]) {
  const { hw, ...piece } = STRONGHOLD.barricade, group = context.groupSeq++;
  for (const [dx, dy, len] of runs) {
    const count = Math.round(len / (2 * hw));
    for (let index = 0; index < count; index++) {
      const scenery = place(context, 'wall', { ...piece, hw, x: positionX + dx + (index - (count - 1) / 2) * 2 * hw, y: positionY + dy, rot: 0, group }, anywhere);
      if (scenery) scenery.camp = campAt(positionX, positionY);
    }
  }
}

export function stronghold(context: Context) {
  const plan = context.recipe.special!.stronghold!;
  if (plan.core) return doors(context, plan);
  const { lines, gate, headStart, camps, start } = plan;
  context.anchors.lines = [];
  barricades(context, start.x, start.y, camps[0].barricades);
  for (const { y: positionY, gates, dividers } of lines) {
    wall(context, positionY, gates, gate.half);
    for (const [positionX, y0] of dividers) cliffRow(context, [[positionX, y0], [positionX, positionY]], STRONGHOLD.cliffR, ROCK);
    for (const { x: positionX } of gates) {
      approach(context, positionX, positionY, gate.half);
      keepClear(context, positionX, positionY, gate.clear);
      keepClear(context, positionX, positionY, STRONGHOLD.way, positionX, positionY + STRONGHOLD.approach.clear);
      keepClear(context, positionX, positionY, STRONGHOLD.way, positionX, positionY - headStart); // the open ground the swarm crosses
    }
    for (const { x: positionX } of gates) barricades(context, positionX, positionY, camps[context.anchors.lines.length + 1].barricades);
    context.anchors.lines.push({ gates: gates.map((gate) => [gate.x, positionY]), heads: gates.map((gate) => [gate.x, positionY - headStart]) });
  }
}

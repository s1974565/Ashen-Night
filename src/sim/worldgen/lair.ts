import type { Point } from '../../core/math.ts';
import type { Context } from './types.ts';
// Where a giant lies until it wakes (GIANT.when `lies`, GIANT.lair): on a broad back of the mountains beside the mouth of the dam's valley, as one of them, where those who hold any of the lines have it
// before their eyes. The mountains there differ with every seed, so the place and the height of that back are looked for, and the land is brought to it.
// map.anchors.lair {x, y, facing (toward the mouth)}
import { ENEMIES, GIANT, PLAYER } from '../../config/index.ts';
import { DEFENCE } from '../../config/missions/defence.ts';
import { besideGate } from '../../core/world/gate.ts';
import { TAU, clamp, lerp, smoothstep } from '../../core/math.ts';
import { fbm, ridged } from '../../core/noise.ts';
import { shownFrom } from '../sight.ts';
import { sampleGrid } from '../terrain.ts';
import { MASK } from './context.ts';
import { everyCell, stampShape } from './grid.ts';

const LAIR = GIANT.lair, { radius: WIDE, height: TALL } = ENEMIES[GIANT.enemy];

/** Where people stand that night, line by line: on the bridges and behind the doors, and last around the core. */
function postsOf({ lines, core }: typeof DEFENCE, land: (positionX: number, positionY: number) => number) {
  const { over } = DEFENCE.barrage, eye = PLAYER.eye.mech, at = ([positionX, positionY]: readonly number[], up = 0): [number,number,number] => [positionX, positionY, land(positionX, positionY) + up + eye];
  return [
    ...lines.map(({ gates }) => gates.flatMap((gun) => [at(besideGate(gun, 0, LAIR.behind[0]), over), at(besideGate(gun, 0, LAIR.behind[1]))])),
    Array.from({ length: 8 }, (_, index) => at([core.x + Math.cos((index * TAU) / 8) * LAIR.round, core.y + Math.sin((index * TAU) / 8) * LAIR.round]))
  ];
}

const mean = (list: number[]) => list.reduce((sum, slot) => sum + slot, 0) / list.length;
const betterHalf = (list: number[]) => list.toSorted((first, second) => second - first).slice(0, list.length / 2);

/** The place and the height of the ground there from which it is seen best by all of them. */
function findPlace(context: Context, way: Point & { dy: number }, stands: [number,number,number][][], land: (positionX: number, positionY: number) => number) {
  let best = null, most = -1;
  for (const side of [-1, 1]) for (let index = LAIR.beside[0]; index <= LAIR.beside[1]; index += LAIR.step) for (let otherIndex = LAIR.out[0]; otherIndex <= LAIR.out[1]; otherIndex += LAIR.step) for (let foot = LAIR.foot[0]; foot <= LAIR.foot[1]; foot += LAIR.step) {
    const positionX = way.x - way.dy * index * side, positionY = way.y + way.dy * otherIndex, body = { x: positionX, y: positionY, foot, tall: TALL * LAIR.shows, wide: LAIR.back[1] };
    // how well it shows from a post, the less the steeper one has to look up
    const from = (post: [number,number,number]) => clamp(shownFrom(post, body, land) / LAIR.well, 0, 1) * (1 - smoothstep(
      ...LAIR.over, (foot + body.tall - post[2]) / Math.hypot(positionX - post[0], positionY - post[1])
    ));
    const seen = stands.map((posts) => posts.map(from));
    const worth = Math.min(...seen.map((list) => mean(betterHalf(list)))) + mean(seen.flat()) - Math.abs(land(positionX, positionY) - foot) * LAIR.moved;
    if (worth > most) { most = worth; best = { x: positionX, y: positionY, foot }; }
  }
  return best;
}

export function* layLair(context: Context) {
  const def = context.valley?.def, [way] = context.passes;
  if (!def?.dam || !way) return;
  const { grid, height } = context, map = { ...grid, data: height }, land = (positionX: number, positionY: number) => sampleGrid(map, positionX, positionY);
  const at = findPlace(context, way, postsOf(context.recipe.special!.stronghold as typeof DEFENCE, land), land), { back: [flat, edge], rough, crags } = LAIR, before = height.slice();
  context.anchors.lair = { x: at!.x, y: at!.y, facing: Math.atan2(way.y - at!.y, way.x - at!.x) };
  yield* everyCell(grid, (index, positionX, positionY) => {
    const distance = Math.hypot(positionX - at!.x, positionY - at!.y) + (fbm(positionX / rough[1], positionY / rough[1], context.seed + 241, 3) - 0.5) * rough[0];
    if (distance >= edge || context.valley!.d[index] <= 0) return;
    const slot = smoothstep(flat, edge, distance), crag = (ridged(
      positionX / crags[1], positionY / crags[1], context.seed + 243, 4
    ) - 0.5) * crags[0] * 4 * slot * (1 - slot); // broken rock where it falls away
    height[index] = lerp(at!.foot + (before[index] - at!.foot) * LAIR.keeps, before[index], slot) + crag * smoothstep(0, crags[1], context.valley!.d[index]);
  });
  stampShape(grid, at!.x, at!.y, 0, 0, 0, WIDE * 1.5, 0, (index) => { context.mask[index] |= MASK.KEEP; });
}

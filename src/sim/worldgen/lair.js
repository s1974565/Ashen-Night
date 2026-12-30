// Where a giant lies until it wakes (GIANT.when `lies`, GIANT.lair): on a broad back of the mountains beside the mouth of the dam's valley, as one of them, where those who hold any of the lines have it
// before their eyes. The mountains there differ with every seed, so the place and the height of that back are looked for, and the land is brought to it.
// map.anchors.lair {x, y, facing (toward the mouth)}
import { ENEMIES, GIANT, PLAYER } from '../../config/index.js';
import { DEFENCE } from '../../config/defence.js';
import { besideGate } from '../../core/gate.js';
import { TAU, clamp, lerp, smoothstep } from '../../core/math.js';
import { fbm, ridged } from '../../core/noise.js';
import { shownFrom } from '../sight.js';
import { sampleGrid } from '../terrain.js';
import { M } from './context.js';
import { everyCell, stampShape } from './grid.js';

const L = GIANT.lair, { radius: WIDE, height: TALL } = ENEMIES[GIANT.enemy];

/** Where people stand that night, line by line: on the bridges and behind the doors, and last around the core. */
function postsOf({ lines, core }, land) {
  const { over } = DEFENCE.barrage, eye = PLAYER.eye.mech, at = ([x, y], up = 0) => [x, y, land(x, y) + up + eye];
  return [...lines.map(({ gates }) => gates.flatMap((g) => [at(besideGate(g, 0, L.behind[0]), over), at(besideGate(g, 0, L.behind[1]))])), Array.from({ length: 8 }, (_, k) => at([core.x + Math.cos((k * TAU) / 8) * L.round, core.y + Math.sin((k * TAU) / 8) * L.round]))];
}

const mean = (list) => list.reduce((sum, k) => sum + k, 0) / list.length;
const betterHalf = (list) => list.toSorted((a, b) => b - a).slice(0, list.length / 2);

/** The place and the height of the ground there from which it is seen best by all of them. */
function findPlace(ctx, way, stands, land) {
  let best = null, most = -1;
  for (const side of [-1, 1]) for (let b = L.beside[0]; b <= L.beside[1]; b += L.step) for (let o = L.out[0]; o <= L.out[1]; o += L.step) for (let foot = L.foot[0]; foot <= L.foot[1]; foot += L.step) {
    const x = way.x - way.dy * b * side, y = way.y + way.dy * o, body = { x, y, foot, tall: TALL * L.shows, wide: L.back[1] };
    // how well it shows from a post, the less the steeper one has to look up
    const from = (post) => clamp(shownFrom(post, body, land) / L.well, 0, 1) * (1 - smoothstep(...L.over, (foot + body.tall - post[2]) / Math.hypot(x - post[0], y - post[1])));
    const seen = stands.map((posts) => posts.map(from));
    const worth = Math.min(...seen.map((list) => mean(betterHalf(list)))) + mean(seen.flat()) - Math.abs(land(x, y) - foot) * L.moved;
    if (worth > most) { most = worth; best = { x, y, foot }; }
  }
  return best;
}

export function* layLair(ctx) {
  const def = ctx.valley?.def, [way] = ctx.passes;
  if (!def?.dam || !way) return;
  const { grid, height } = ctx, map = { ...grid, data: height }, land = (x, y) => sampleGrid(map, x, y);
  const at = findPlace(ctx, way, postsOf(ctx.recipe.special.stronghold, land), land), { back: [flat, edge], rough, crags } = L, before = height.slice();
  ctx.anchors.lair = { x: at.x, y: at.y, facing: Math.atan2(way.y - at.y, way.x - at.x) };
  yield* everyCell(grid, (i, x, y) => {
    const d = Math.hypot(x - at.x, y - at.y) + (fbm(x / rough[1], y / rough[1], ctx.seed + 241, 3) - 0.5) * rough[0];
    if (d >= edge || ctx.valley.d[i] <= 0) return;
    const k = smoothstep(flat, edge, d), crag = (ridged(x / crags[1], y / crags[1], ctx.seed + 243, 4) - 0.5) * crags[0] * 4 * k * (1 - k); // broken rock where it falls away
    height[i] = lerp(at.foot + (before[i] - at.foot) * L.keeps, before[i], k) + crag * smoothstep(0, crags[1], ctx.valley.d[i]);
  });
  stampShape(grid, at.x, at.y, 0, 0, 0, WIDE * 1.5, 0, (i) => { ctx.mask[i] |= M.KEEP; });
}


import type { Gun } from '../terrain.ts';
import type { Context, ObjectSpec } from './types.ts';
// The rings of barricades, guns and lamps around the shelters of a village (RINGS, config/missions/finale.ts; which rings: the recipe's special.rings),
// open to the south, the outermost in the hole of the rampart (rampart.ts). Leaves map.anchors.rings: the places of the small guns, ring by
// ring in the order of the recipe, [[{x, y, aim, up?, stand?}, ...], ...].
import { RINGS } from '../../config/missions/finale.ts';
import { STRONGHOLD } from '../../config/world/worldgen.ts';
import { NORTH, TAU } from '../../core/math.ts';
import { MASK, inArena, keepClear } from './context.ts';
import { gunStand } from './gunstand.ts';
import { addDecor, place } from './place.ts';

const { hw, ...LOW } = STRONGHOLD.barricade, OPEN = { forbid: MASK.WATER | MASK.ROAD };
/** What a stretch is made of: how many pieces of which kind, and each of them. */
const BUILD: Record<string, [number, string, Partial<ObjectSpec>]> = {
  wall: [4, 'wall', LOW], container: [2, 'container', { hh: 21, height: 50 }], truck: [3, 'truck', { hh: 14, height: 38, style: 'military' }],
  patch: [3, 'wall', { hh: 10, height: 38, style: 'patch', shots: false }],
};
const LOW_ONES = ['wall', 'patch'];

/** The way along the ring through (x, y), whose outside is at angle a: so far beside it and behind it. */
const spot = (positionX: number, positionY: number, angle: number, beside: number, behind: number) => ({
  x: positionX - Math.sin(angle) * beside - Math.cos(angle) * behind,
  y: positionY + Math.cos(angle) * beside - Math.sin(angle) * behind
});

function stretch(context: Context, build: string, positionX: number, positionY: number, angle: number, long: number) {
  const [count, kind, piece] = BUILD[build], half = long / count / 2, group = context.groupSeq++, at = (index: number) => (index - (count - 1) / 2) * 2 * half;
  for (let index = 0; index < count; index++) place(context, kind, { ...piece, ...spot(positionX, positionY, angle, at(index), 0), hw: half, rot: angle + TAU / 4, group }, OPEN);
  addDecor(context, 'lamp', ...Object.values(spot(positionX, positionY, angle, long / 2, 40)) as [number, number], angle);
}

const tower = (context: Context, positionX: number, positionY: number, angle: number, beside: number, behind: number) => place(
  context, 'watchtower',
  { ...spot(positionX, positionY, angle, beside, behind), rot: angle, group: context.groupSeq++ }, OPEN
);

/** One arc of a ring; adds the places of its guns to `posts`. */
function arc(
  context: Context, mx: number, my: number, radius: number,
  { from, to, build, long = RINGS.long, gap = RINGS.gap, lines = 1, stand = [] }: { from: number, to: number, build: string[], long?: number, gap?: number, lines?: number, stand?: number[] },
  posts: Gun[]
) {
  const step = long + gap, count = Math.max(1, Math.round(((to - from) * radius) / step)), turn = (to - from) / count;
  for (let slot = 0; slot < count; slot++) {
    const angle = NORTH + from + (slot + 0.5) * turn, positionX = mx + Math.cos(angle) * radius, positionY = my + Math.sin(angle) * radius, of = build[slot % build.length];
    if (!inArena(context, positionX, positionY, RINGS.edge)) continue;
    stretch(context, of, positionX, positionY, angle, turn * radius - gap);
    if (LOW_ONES.includes(of)) {
      for (let line = 0; line < lines; line++) for (const side of [-1, 1]) {
        const post = { ...spot(positionX, positionY, angle, side * RINGS.beside[line], RINGS.back + line * RINGS.deep), aim: angle };
        posts.push(stand[line] ? gunStand(context, post, stand[line], 'scrapstand') : post);
      }
    } else if (slot % RINGS.tower === 1) tower(context, positionX, positionY, angle, 0, 60);
    keepClear(context, positionX, positionY, step / 2 + (lines - 1) * RINGS.deep);
  }
}

export function rings(context: Context) {
  const mx = RINGS.middle[0] * context.w, my = RINGS.middle[1] * context.h;
  context.anchors.rings = context.recipe.special!.rings!.map((row) => {
    const { r: radius } = row, arcs = "arcs" in row ? row.arcs : undefined;
    if (!arcs) return context.anchors.turrets!.filter((mount) => mount.ring === 1); // on the inner wall
    const posts: Gun[] = [];
    for (const row of arcs) arc(context, mx, my, radius, row, posts);
    return posts;
  });
  for (const [offsetX, offsetY] of RINGS.shelters.at) {
    const positionX = offsetX * context.w, positionY = offsetY * context.h;
    place(context, 'bunker', { x: positionX, y: positionY, rot: 0, style: 'concrete', group: context.groupSeq++ }, OPEN);
    keepClear(context, positionX, positionY, RINGS.shelters.clear);
  }
}

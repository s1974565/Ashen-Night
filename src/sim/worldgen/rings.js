// The rings of barricades, guns and lamps around the shelters of a village (RINGS, config/finale.js; which rings: the recipe's special.rings),
// open to the south, the outermost in the hole of the rampart (rampart.js). Leaves map.anchors.rings: the places of the small guns, ring by
// ring in the order of the recipe, [[{x, y, aim, up?, stand?}, ...], ...].
import { RINGS } from '../../config/finale.js';
import { STRONGHOLD } from '../../config/worldgen.js';
import { NORTH, TAU } from '../../core/math.js';
import { M, inArena, keepClear } from './context.js';
import { gunStand } from './gunstand.js';
import { addDecor, place } from './place.js';

const { hw, ...LOW } = STRONGHOLD.barricade, OPEN = { forbid: M.WATER | M.ROAD };
/** What a stretch is made of: how many pieces of which kind, and each of them. */
const BUILD = {
  wall: [4, 'wall', LOW], container: [2, 'container', { hh: 21, height: 50 }], truck: [3, 'truck', { hh: 14, height: 38, style: 'military' }],
  patch: [3, 'wall', { hh: 10, height: 38, style: 'patch', shots: false }],
};
const LOW_ONES = ['wall', 'patch'];

/** The way along the ring through (x, y), whose outside is at angle a: so far beside it and behind it. */
const spot = (x, y, a, beside, behind) => ({ x: x - Math.sin(a) * beside - Math.cos(a) * behind, y: y + Math.cos(a) * beside - Math.sin(a) * behind });

function stretch(ctx, build, x, y, a, long) {
  const [n, kind, piece] = BUILD[build], half = long / n / 2, group = ctx.groupSeq++, at = (i) => (i - (n - 1) / 2) * 2 * half;
  for (let i = 0; i < n; i++) place(ctx, kind, { ...piece, ...spot(x, y, a, at(i), 0), hw: half, rot: a + TAU / 4, group }, OPEN);
  addDecor(ctx, 'lamp', ...Object.values(spot(x, y, a, long / 2, 40)), a);
}

const tower = (ctx, x, y, a, beside, behind) => place(ctx, 'watchtower', { ...spot(x, y, a, beside, behind), rot: a, group: ctx.groupSeq++ }, OPEN);

/** One arc of a ring; adds the places of its guns to `posts`. */
function arc(ctx, mx, my, r, { from, to, build, long = RINGS.long, gap = RINGS.gap, lines = 1, stand = [] }, posts) {
  const step = long + gap, n = Math.max(1, Math.round(((to - from) * r) / step)), turn = (to - from) / n;
  for (let k = 0; k < n; k++) {
    const a = NORTH + from + (k + 0.5) * turn, x = mx + Math.cos(a) * r, y = my + Math.sin(a) * r, of = build[k % build.length];
    if (!inArena(ctx, x, y, RINGS.edge)) continue;
    stretch(ctx, of, x, y, a, turn * r - gap);
    if (LOW_ONES.includes(of)) {
      for (let line = 0; line < lines; line++) for (const side of [-1, 1]) {
        const post = { ...spot(x, y, a, side * RINGS.beside[line], RINGS.back + line * RINGS.deep), aim: a };
        posts.push(stand[line] ? gunStand(ctx, post, stand[line], 'scrapstand') : post);
      }
    } else if (k % RINGS.tower === 1) tower(ctx, x, y, a, 0, 60);
    keepClear(ctx, x, y, step / 2 + (lines - 1) * RINGS.deep);
  }
}

export function rings(ctx) {
  const mx = RINGS.middle[0] * ctx.w, my = RINGS.middle[1] * ctx.h;
  ctx.anchors.rings = ctx.recipe.special.rings.map(({ r, arcs }) => {
    if (!arcs) return ctx.anchors.turrets.filter((p) => p.ring === 1); // on the inner wall
    const posts = [];
    for (const row of arcs) arc(ctx, mx, my, r, row, posts);
    return posts;
  });
  for (const [u, v] of RINGS.shelters.at) {
    const x = u * ctx.w, y = v * ctx.h;
    place(ctx, 'bunker', { x, y, rot: 0, style: 'concrete', group: ctx.groupSeq++ }, OPEN);
    keepClear(ctx, x, y, RINGS.shelters.clear);
  }
}

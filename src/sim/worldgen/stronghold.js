// A pass closed by walls (DEFENCE or BREACH, whichever the recipe's special.stronghold is): per line a wall of rock with its gates and rock
// between the ways that lead to them. Where people hold the gates (DEFENCE, whose core they guard) each has a yard behind it with bunkers,
// sandbags, lamps and supplies; the swarm's have what it has grown over the way in, and cover for whoever attacks them.
// Leaves map.anchors.lines [{gates: [[x, y]], heads: [[x, y]]}] and anchors.core.
import { campAt } from '../../config/breach.js';
import { STRONGHOLD } from '../../config/worldgen.js';
import { keepClear } from './context.js';
import { cliff, cliffRow } from './cliffs.js';
import { arch } from './hive.js';
import { addDecor, place, strew } from './place.js';
import { lineOf } from './settlements/common.js';
import { pave } from './surface.js';

const S = STRONGHOLD, OUTSIDE = 300; // the walls run on this far past the arena
const anywhere = { forbid: 0, gap: 0 }, ROCK = { jitter: S.jitter, fixed: true };

/** Rock from one gate to the next, its last cliffs right beside the opening. */
function wall(ctx, y, gates, half) {
  const edge = half + S.cliffR[1] * 0.9;
  let x0 = -OUTSIDE;
  for (const x1 of [...gates.map((g) => g.x), ctx.w + OUTSIDE + edge]) {
    const to = x1 - edge;
    cliffRow(ctx, [[x0, y], [to, y]], S.cliffR, ROCK);
    cliff(ctx, to, y, S.cliffR[1], ctx.groupSeq, true); // a row ends wherever its last step falls: close the rest
    x0 = x1 + edge;
  }
}

/** Behind a gate: two bunkers, a low line of sandbags the crew stands at, lamps on both sides and what a garrison leaves lying about. */
function yard(ctx, x, y, half) {
  const group = ctx.groupSeq++, { bunker, sandbags, lamp, stores } = S.yard;
  pave(ctx, x, y + 60, 0, half, 260, 0, 'gravel');
  for (const side of [-1, 1]) {
    place(ctx, 'bunker', { x: x + side * bunker[0], y: y + bunker[1], rot: 0, style: 'concrete', group }, anywhere);
    lineOf(ctx, 'sandbag', x + side * sandbags.x[0], y + sandbags.y, x + side * sandbags.x[1], y + sandbags.y, { seg: 60, group, place: anywhere });
    addDecor(ctx, 'lamp', x + side * lamp[0], y + lamp[1], 0);
    place(ctx, 'crate', { x: x + side * stores[0], y: y + stores[1], group }, anywhere);
  }
  strew(ctx, ['barrel', 'debris', 'tire'], S.yard.litter, x, y + 330, 260, 90);
}

/** Around a gate of the swarm's: trodden ground, arches over the way in and out, low rows of plates to hide behind. */
function approach(ctx, x, y, half) {
  const group = ctx.groupSeq++, { cover, litter, arches } = S.approach;
  pave(ctx, x, y, 0, half, 300, 0, 'ash');
  for (const [dx, dy, len] of cover) lineOf(ctx, 'scutes', x + dx - len / 2, y + dy, x + dx + len / 2, y + dy, { seg: 60, group, place: anywhere });
  // no rib stands in the way of another gate
  const free = (rx, ry) => !ctx.anchors.lines.some((l) => l.gates.some(([gx, gy]) => Math.abs(gx - rx) < S.way && Math.abs(gy - ry) < arches.apart));
  for (const dy of arches.at) if (free(x - arches.off, y + dy) && free(x + arches.off, y + dy)) arch(ctx, x, y + dy, arches.off);
  strew(ctx, ['husk', 'resin', 'root', 'skeleton'], litter, x, y + 380, 260, 160);
}

/** The barricades a camp around (x, y) is given once it is pitched (sim/director/breach.js): until then they wait, out of everybody's way. */
function barricades(ctx, x, y, runs) {
  const { hw, ...piece } = S.barricade, group = ctx.groupSeq++;
  for (const [dx, dy, len] of runs) {
    const n = Math.round(len / (2 * hw));
    for (let i = 0; i < n; i++) {
      const o = place(ctx, 'wall', { ...piece, hw, x: x + dx + (i - (n - 1) / 2) * 2 * hw, y: y + dy, rot: 0, group }, anywhere);
      if (o) o.camp = campAt(x, y);
    }
  }
}

export function stronghold(ctx) {
  const { lines, core, gate, headStart, camps, start } = ctx.recipe.special.stronghold, dress = core ? yard : approach;
  ctx.anchors.lines = [];
  if (camps) barricades(ctx, start.x, start.y, camps[0].barricades);
  for (const { y, gates, dividers } of lines) {
    wall(ctx, y, gates, gate.half);
    for (const [x, y0] of dividers) cliffRow(ctx, [[x, y0], [x, y]], S.cliffR, ROCK);
    for (const { x } of gates) {
      dress(ctx, x, y, gate.half);
      keepClear(ctx, x, y, gate.clear);
      if (!core) keepClear(ctx, x, y, S.way, x, y + S.approach.clear);
      keepClear(ctx, x, y, S.way, x, y - headStart); // the open ground the swarm crosses
    }
    if (camps) for (const { x } of gates) barricades(ctx, x, y, camps[ctx.anchors.lines.length + 1].barricades);
    ctx.anchors.lines.push({ gates: gates.map((g) => [g.x, y]), heads: gates.map((g) => [g.x, y - headStart]) });
  }
  if (!core) return;
  ctx.anchors.core = [core.x, core.y];
  keepClear(ctx, core.x, core.y, S.way);
}

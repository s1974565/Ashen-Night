// The flood doors of the valley (DEFENCE; ground: valley.js): at each the abutments to both sides of the opening, walls of concrete that hold the hills back from the river, with the towers
// the leaves hang from; and on the hills behind it the post that holds it: shelters, stores, lamps along the way up and over.
// Leaves map.anchors.lines [{gates: [[x, y]], heads: [[x, y]]}] and anchors.core.
import { DEFENCE } from '../../config/defence.js';
import { STRONGHOLD } from '../../config/worldgen.js';
import { besideGate, hillRise } from '../../core/gate.js';
import { keepClear } from './context.js';
import { addDecor, commitObstacle, makeObstacle } from './place.js';

const D = STRONGHOLD.door, SIDES = [-1, 1], { over: OVER, deck: [, BACK], hill: HILL, ramp: RAMP } = DEFENCE.barrage;

/**
 * What stands beside door g to both sides: a wing wall before the hill, from the opening into the rock, over which nobody gets from outside, with the two legs of the tower at its end, and a spur from it back into the rock before it, so that nobody
 * walks around its end; and behind the bridge the abutment that holds the hill back from the river, in parts whose tops go down with the hill.
 * Between them the way from the hill onto the bridge is free.
 */
function abutments(ctx, g) {
  const { hh, behind, parts, kerb, wing, spur, piers } = D.abutment, long = behind / parts, { step } = ctx.valley.def, floor = step * (g.line + 1);
  const put = (side, u, v, spec) => {
    const [x, y] = besideGate(g, side * u, v), o = commitObstacle(ctx, makeObstacle(ctx, 'floodgate', { x, y, rot: g.rot - Math.PI / 2, height: OVER, shots: false, group: ctx.groupSeq++, ...spec }));
    o.side = side; // of the opening
    o.level = floor;
    ctx.fixed.add(o);
  };
  for (const side of SIDES) {
    put(side, g.half + wing.long / 2, -wing.hw, { hw: wing.hw, hh: wing.long / 2, height: step + OVER + wing.over, crest: floor + OVER + wing.over, style: 'wing' });
    for (const v of piers.at) put(side, g.half + piers.hh, v, { hw: piers.hw, hh: piers.hh, height: piers.height, shots: true, style: 'pier' });
    put(side, g.half + spur.from, -wing.hw * 2 - spur.hw, { hw: spur.hw, hh: spur.hh, height: step + OVER + wing.over, crest: floor + OVER + wing.over, style: 'spur' });
    for (let i = 0; i < parts; i++) put(side, g.half + hh, BACK + 6 + long * (i + 0.5), { hw: long / 2, hh, crest: floor + OVER * hillRise(HILL, BACK + 6 + long * i) + kerb, style: i ? 'back' : 'head' });
  }
}

/** The post behind it, and room at the foot of the ramps. */
function post(ctx, g) {
  const group = ctx.groupSeq++, { foot, shelter, lamps, stores } = D.post;
  for (const side of SIDES) {
    keepClear(ctx, ...besideGate(g, side * (g.half + RAMP.from + RAMP.wide / 2), HILL.crest + HILL.back + foot / 2), foot);
    for (const [kind, [u, v], style] of [['bunker', shelter, 'shelter'], ['crate', stores, 'locker']]) {
      const [x, y] = besideGate(g, side * (g.half + u), v);
      commitObstacle(ctx, makeObstacle(ctx, kind, { x, y, rot: g.rot, group, style }));
    }
    for (const [u, v] of lamps) addDecor(ctx, 'doorlight', ...besideGate(g, side * (g.half + u), v), g.rot + (side * Math.PI) / 2 + Math.PI / 2);
  }
}

export function doors(ctx, { lines, core, gate }) {
  ctx.anchors.lines = lines.map(({ gates }, line) => {
    for (const g of ctx.valley.gates.filter((o) => o.line === line)) {
      abutments(ctx, g);
      post(ctx, g);
      keepClear(ctx, g.x, g.y, gate.clear);
      keepClear(ctx, ...besideGate(g, 0, -gate.clear), D.way, ...g.head);
    }
    return { gates: gates.map((g) => [g.x, g.y]), heads: gates.map((g) => g.head) };
  });
  ctx.anchors.core = [core.x, core.y];
  keepClear(ctx, core.x, core.y, STRONGHOLD.way);
}

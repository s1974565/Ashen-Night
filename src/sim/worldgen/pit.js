// What covers the ground of the open-pit mine (its shape: pitwalls.js) and what the company left there: haul roads down across the benches, bays dug into the wall with its machines and
// sheds, spoil, ruts and puddles.
import { GROWTH, PIT } from '../../config/worldgen.js';
import { SURFACE_ID } from '../../config/catalog.js';
import { polylineDist } from '../../core/geom.js';
import { TAU, clamp, lerp, smoothstep } from '../../core/math.js';
import { fbm } from '../../core/noise.js';
import { sampleGrid } from '../terrain.js';
import { M, W, cellIndex, maskAt, outside, perEdge } from './context.js';
import { everyCell } from './grid.js';
import { growthAt } from './growth.js';
import { arch } from './hive.js';
import { floorAt, footAt, roadLevel, sideOf } from './pitwalls.js';
import { OFF_ROAD, addDecor, commitObstacle, makeObstacle, place, strew } from './place.js';
import { pave } from './surface.js';

const OUTSIDE = { forbid: M.WATER | M.ROAD, outside: true, gap: 0 };

/** Rock on the faces, broken stone and dust on the benches, the haul roads worn into both. */
export function* paintPit(ctx) {
  if (!ctx.recipe.special?.pit) return;
  const g = ctx.grid, H = ctx.height, S = ctx.surface, { rock, gravel, dirt, ash } = SURFACE_ID, { hauls, track = [] } = ctx.recipe.special.pit, { half, left } = PIT.paint.track;
  yield* everyCell(g, (i, x, y) => {
    const c = i % g.cols, r = (i / g.cols) | 0;
    if (c < 1 || r < 1 || c > g.cols - 2 || r > g.rows - 2) return;
    const slope = Math.hypot(H[i + 1] - H[i - 1], H[i + g.cols] - H[i - g.cols]) / (2 * g.cell), n = fbm(x / 170, y / 170, ctx.seed + 83, 3), P = PIT.paint;
    if (outside(ctx, x, y) > 0) {
      S[i] = slope > P.face + (n - 0.5) * 0.5 ? rock : n > P.dust ? ash : n > P.dirt ? dirt : gravel;
      if (slope < P.face) for (const h of hauls) {
        const level = h.side === sideOf(ctx, x, y) ? roadLevel(h, y) : null;
        if (level !== null && Math.abs(H[i] - level) < 4) S[i] = dirt;
      }
    } else if (slope > P.step + (n - 0.5) * 0.16) S[i] = gravel;
    else if (n < left && track.length && polylineDist(track, x + (n - 0.5) * 120, y) < half) S[i] = dirt;
  });
}

// ---------- what was left there ----------

/** A frame at the edge of the arena beside (or before) a bay: at(u outward, v along the edge) -> [x, y]; turn(a): a direction in it, 0 outward. */
function bayFrame(ctx, { side, at }) {
  const [ox, oy, a] = { w: [0, at, Math.PI], e: [ctx.w, at, 0], n: [at, 0, -Math.PI / 2], s: [at, ctx.h, Math.PI / 2] }[side], c = Math.cos(a), s = Math.sin(a);
  return { at: (u, v) => [ox + c * u - s * v, oy + s * u + c * v], turn: (b) => a + b };
}

/** Stands something at (u, v) of a bay, a little off and turned a little, as things are that were left there. */
function leave(ctx, f, kind, u, v, turn, spec = {}) {
  const { rng } = ctx, [x, y] = f.at(u + rng.range(-12, 12), v + rng.range(-12, 12));
  return place(ctx, kind, { x, y, rot: f.turn(turn + rng.range(-0.12, 0.12)), ...spec }, OUTSIDE);
}

const BAYS = {
  /** The site's yard: a workshop, the office in containers, fuel, trucks that never went out again. */
  yard(ctx, f, { deep, half }) {
    const { rng } = ctx, D = deep;
    leave(ctx, f, 'warehouse', D * 0.68, -half * 0.42, Math.PI, { hw: 74, hh: 96, height: 92, style: 'metal' });
    leave(ctx, f, 'container', D * 0.74, half * 0.16, 1.5, { style: 'white' });
    leave(ctx, f, 'container', D * 0.5, half * 0.24, 1.7, { style: 'rust' });
    leave(ctx, f, 'tank', D * 0.72, half * 0.55, 0, { r: 36, style: 'fuel' });
    leave(ctx, f, 'watertower', D * 0.8, half * 0.86, 0, { r: 32, height: 210 });
    leave(ctx, f, 'truck', D * 0.3, half * 0.52, 2.5, HAUL);
    leave(ctx, f, 'truck', D * 0.32, -half * 0.78, -0.5, HAUL);
    strew(ctx, ['tire', 'tire', 'barrel', 'debris', 'cone'], rng.int(12, 16), ...f.at(D * 0.4, 0), D * 0.4, half * 0.8);
  },
  /** The excavator where it stopped digging, a truck still waiting under its belt. */
  excavator(ctx, f, { deep }) {
    const { rng } = ctx;
    machine(ctx, ...f.at(deep * 0.5, 0), f.turn(-1.7));
    leave(ctx, f, 'truck', deep * 0.12, -420, 0.9, HAUL);
    leave(ctx, f, 'truck', deep * 0.16, 260, -1.9, HAUL);
    leave(ctx, f, 'container', deep * 0.2, 560, 0.3, { style: 'rust' });
    strew(ctx, ['rubble', 'debris', 'tire', 'barrel'], rng.int(20, 28), ...f.at(deep * 0.3, 60), deep * 0.35, 800);
  },
  /** Crusher and silo, the belt that took the ore up over the benches to the rim. */
  crusher(ctx, f, { deep, half }) {
    const { rng } = ctx;
    leave(ctx, f, 'silo', deep * 0.66, -half * 0.5, 0, { r: 40, height: 230, style: 'cement' });
    leave(ctx, f, 'silo', deep * 0.72, -half * 0.5 + 92, 0, { r: 36, height: 200, style: 'cement' });
    leave(ctx, f, 'factory', deep * 0.6, half * 0.28, Math.PI, { hw: 80, hh: 100, height: 150, style: 'plant' });
    belt(ctx, f, deep * 0.7, -half * 0.12, 0.08, 400, 520);
    leave(ctx, f, 'truck', deep * 0.24, half * 0.75, -1.2, HAUL);
    strew(ctx, ['rubble', 'rubble', 'debris', 'barrel'], rng.int(12, 16), ...f.at(deep * 0.35, 0), deep * 0.4, half * 0.8);
  },
  /** Trucks run down here to be stripped for parts. */
  graveyard(ctx, f, { deep, half }) {
    for (const [u, v, a] of [[0.3, -0.7, 0.4], [0.62, -0.42, 1.9], [0.35, 0.02, 2.8], [0.7, 0.3, 0.9], [0.36, 0.66, -0.7]]) leave(ctx, f, 'truck', deep * u, half * v, a, HAUL);
    leave(ctx, f, 'wreck', deep * 0.5, half * 0.9, 1, { hw: 52, hh: 26, height: 44 });
    leave(ctx, f, 'crane', deep * 0.8, -half * 0.05, 2.6, { hw: 15, hh: 15, height: 340 });
    strew(ctx, ['tire', 'tire', 'tire', 'debris', 'barrel'], ctx.rng.int(18, 24), ...f.at(deep * 0.45, 0), deep * 0.5, half * 0.9);
  },
  /** The gate of the mine at the end of a deep cut, ribs of the swarm's over it. */
  mouth(ctx, f) {
    const { cut, hw, hh, height } = PIT.mouth, [x, y] = f.at(cut + hw, 0);
    const o = commitObstacle(ctx, makeObstacle(ctx, 'minemouth', { x, y, rot: f.turn(Math.PI), hw, hh, height, style: 'great' }));
    ctx.fixed.add(o);
    const [ax, ay] = f.at(cut - 34, 0);
    arch(ctx, ax, ay, 285);
    belt(ctx, f, 60, 1150, -0.06, 430, 560);
    leave(ctx, f, 'wagon', cut * 0.3, -40, 0, { hw: 50, hh: 14, height: 44, style: 'hopper' });
    leave(ctx, f, 'truck', cut * 0.2, 330, 2.1, HAUL);
    strew(ctx, ['root', 'resin', 'husk', 'egg', 'rubble', 'debris'], 40, ...f.at(cut * 0.45, 0), 560, cut * 0.5);
  },
};

/** An excavator, wherever it stands. */
const machine = (ctx, x, y, rot) => commitObstacle(ctx, makeObstacle(ctx, 'excavator', { x, y, rot }));
const HAUL = { style: 'haul', hw: 46, hh: 26, height: 51 };

/** A belt on trestles up over the benches: from (u, v) of a frame on, `half` of its length to either side of its middle, `rise` high at its end. */
function belt(ctx, f, u, v, turn, half, rise) {
  const [x, y] = f.at(u + half, v);
  commitObstacle(ctx, makeObstacle(ctx, 'conveyor', { x, y, rot: f.turn(turn), hw: half, hh: 16, height: rise }));
}

/** Trucks and lamps along the haul roads. */
function furnish(ctx, h) {
  const { rng } = ctx, H = PIT.haul, f = bayFrame(ctx, { side: h.side, at: 0 }), sign = h.side === 'w' ? -1 : 1;
  const spot = (y, off) => {
    const level = roadLevel(h, y);
    if (level === null) return null;
    for (let u = PIT.start; u < 1300; u += 10) if (Math.abs(sampleGrid(ctx.hgrid, ...f.at(u, y * sign)) - level) < 3) return f.at(u + H.half + off, y * sign);
    return null;
  };
  const [y1, y0] = [h.from[0], h.to[0]].sort((a, b) => b - a), dir = Math.atan2(y0 - y1, 0) - 0;
  for (let y = y1 - rng.range(100, 400); y > y0 + 200; y -= rng.range(...H.lamps)) {
    const at = spot(y, -H.half * 0.86);
    if (at) addDecor(ctx, 'lamp', ...at, rng.range(-0.4, 0.4), { scale: rng.range(1.2, 1.5) });
  }
  for (const t of H.trucks) {
    const at = spot(lerp(y1, y0, t + rng.range(-0.04, 0.04)), rng.range(-8, 12));
    if (at) commitObstacle(ctx, makeObstacle(ctx, 'truck', { x: at[0], y: at[1], rot: -Math.PI / 2 + rng.range(-0.25, 0.25) + (rng.chance(0.3) ? Math.PI : 0), ...HAUL }));
  }
}

/** Puddles and mud in the hollows, the more the deeper; tyres, broken stone and trucks along the edges of the fields, where nobody has to pass. */
function litter(ctx) {
  const { rng, w, h } = ctx, L = PIT.litter;
  for (let k = 0; k < L.puddles; k++) {
    const x = rng.range(80, w - 80), y = h * rng.next() ** 1.7, i = cellIndex(ctx, x, y);
    if (i < 0 || ctx.wclass[i] > W.NONE || maskAt(ctx, x, y) & M.PAVED) continue;
    const n = rng.int(1, 4);
    for (let j = 0; j < n; j++) addDecor(ctx, 'puddle', x + rng.range(-50, 50), y + rng.range(-50, 50), rng.next() * TAU);
    pave(ctx, x, y, 0, 0, 0, rng.range(40, 80), 'dirt');
  }
  for (let k = 0, t = 0; k < L.trucks && t < 60; t++) {
    const side = rng.chance(0.5) ? 1 : -1, x = side < 0 ? rng.range(...L.edge) : w - rng.range(...L.edge), y = rng.range(500, h - 500);
    if (!place(ctx, 'truck', { x, y, rot: rng.next() * TAU, ...HAUL }, OFF_ROAD)) continue;
    strew(ctx, ['tire', 'debris', 'barrel', 'rubble'], rng.int(3, 7), x, y, 90, 90);
    k++;
  }
  for (let k = 0; k < L.stones; k++) {
    const side = rng.chance(0.5) ? 1 : -1, off = rng.next() ** 2 * L.scatter;
    addDecor(ctx, rng.pick(['rubble', 'rubble', 'debris', 'tire']), side < 0 ? off - 20 : w + 20 - off, rng.range(0, h), rng.next() * TAU, { scale: rng.range(0.8, 1.7) });
  }
}

/** Masts of floodlights to both sides of the way down from the first camp. */
function light(ctx, x) {
  const { rng } = ctx, { every, off, to } = PIT.masts;
  for (const side of [-1, 1]) {
    for (let y = ctx.anchors.player[1] - rng.range(0, 200); y > to; y -= rng.range(...every)) {
      addDecor(ctx, 'floodmast', x + side * (off + rng.range(-30, 60)), y, Math.PI / 2 + side * 1.2 + rng.range(-0.3, 0.3));
    }
  }
}

/** Everything the company left in the pit. */
export function placePit(ctx, { bays, hauls, shelves }) {
  for (const b of bays) BAYS[b.kind](ctx, bayFrame(ctx, b), b);
  for (const s of shelves) {
    const f = bayFrame(ctx, s);
    machine(ctx, ...f.at(footAt(ctx, s.side, s.at) + (s.from + s.to) / 2, 0), f.turn(s.turn));
  }
  for (const h of hauls) furnish(ctx, h);
  light(ctx, ctx.w / 2);
  litter(ctx);
}

/** What stands on bare ground where the swarm's land has a grove or a clutch: something of the company's, or a heap of broken stone. */
export function relic(ctx, x, y) {
  const { rng } = ctx, kinds = Object.entries(PIT.bare.relics), all = kinds.reduce((sum, [, w]) => sum + w, 0);
  let t = rng.next() * all;
  const [kind] = kinds.find(([, w]) => (t -= w) <= 0) ?? kinds[0], rot = rng.next() * TAU, near = { forbid: M.WATER | M.ROAD | M.KEEP | M.PAVED | M.SITE };
  const spec = { truck: HAUL, container: { style: rng.pick(['rust', 'white', 'blue']) }, spoil: { style: 'red' } }[kind];
  if (!place(ctx, kind === 'spoil' ? 'rock' : kind, { x, y, ...(kind === 'spoil' ? {} : { rot }), ...spec }, near)) return false;
  strew(ctx, kind === 'spoil' ? ['rubble', 'rubble', 'debris'] : ['tire', 'debris', 'barrel', 'cone'], rng.int(2, 6), x, y, 90, 90);
  return true;
}

/** The swarm's growth over what was left there and up the walls, by how strong it is at the place (growth.js). */
export function overgrow(ctx) {
  const { pit, overrun } = ctx.recipe.special ?? {};
  if (!pit && !overrun) return;
  const { rng, w, h } = ctx, { shroud, walls, left, homes } = GROWTH, up = (x, y) => sampleGrid(ctx.hgrid, x, y) - floorAt(ctx, x, y);
  const { cut, hw, hh } = PIT.mouth, inMouth = (x, y) => y < -cut && y > -cut - hw * 4 && Math.abs(x - w / 2) < hh; // the way down into the mine stays open
  if (pit) ctx.obstacles = ctx.obstacles.filter((o) => o.kind === 'minemouth' || !inMouth(o.x, o.y));
  for (const o of ctx.obstacles) {
    const home = !!overrun && homes.includes(o.kind) && !o.vital;
    if (!(home || left.includes(o.kind)) || !rng.chance(smoothstep(shroud.from, shroud.full, growthAt(ctx, o.x, o.y)))) continue;
    const a = o.hw ?? o.r, b = o.hh ?? o.r, c = Math.cos(o.rot), s = Math.sin(o.rot), long = home ? 0 : Math.max(1, Math.round(a / 60));
    for (let k = 0; k < long; k++) {
      const u = ((k + 0.5) / long - 0.5) * 2 * a * 0.8, v = rng.range(-0.3, 0.3) * b;
      addDecor(ctx, 'shroud', o.x + c * u - s * v, o.y + s * u + c * v, o.rot + rng.range(-0.3, 0.3), { scale: clamp(Math.min(a, 70) / 46, 0.6, 1.5) * rng.range(0.9, 1.25), keep: true });
    }
    if (o.height < (home ? 40 : 120)) continue;
    for (let k = 0, n = rng.int(...(home ? [1, 3] : [2, 4])); k < n; k++) {
      const t = rng.next() * TAU, u = Math.cos(t) * a * 0.95, v = Math.sin(t) * b * 0.95;
      const [x, y] = home ? [o.x + c * u - s * v, o.y + s * u + c * v] : [o.x + u, o.y + v];
      addDecor(ctx, 'vine', x, y, (home ? o.rot : 0) + t + Math.PI, { scale: clamp(o.height / (home ? 200 : 300), home ? 0.3 : 0.5, 1.8) * rng.range(0.7, 1), keep: true });
    }
  }
  if (!pit) return;
  for (let k = 0, n = perEdge(ctx, walls.vines); k < n * 2; k++) { // over the benches, their feet toward the pit
    const t = rng.next(), off = rng.range(...walls.off), side = rng.int(0, 2), y = side === 2 ? -off : t ** 1.5 * h * 0.75;
    const x = side === 0 ? -off : side === 1 ? w + off : t * w;
    if (inMouth(x, y) || !rng.chance(growthAt(ctx, x, y, up(x, y)))) continue;
    addDecor(ctx, 'vine', x, y, [Math.PI, 0, -Math.PI / 2][side] + rng.range(-0.4, 0.4), { scale: rng.range(0.9, 2.2) });
  }
}

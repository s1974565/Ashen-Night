// The valley below the dam (recipe.special.valley; the defence's; what only it has: damvalley.js) and the canyon of the nests (special.canyon, config/canyon.js; it has neither river nor dam, and mesas for
// mountains): a floor where the ways run (the config says where), and from its edge cliffs, scree and wooded shoulders up into the mountains, in the arena as well as outside.
// ctx.valley.d: for every cell how far it lies from the edge of the floor into the rock (less than 0: on the floor). No machine walks up there: circles of rock (`crag`) that nobody sees stand in the slopes.
// The player is stopped by the slope itself (map.steep), and may get about on top of the rock.
import { CAPITAL } from '../../config/capital.js';
import { SURFACE_ID } from '../../config/catalog.js';
import { MAP_RULES } from '../../config/maps.js';
import { VALLEY as V } from '../../config/valley.js';
import { alongGate, behindGate } from '../../core/gate.js';
import { taperDist } from '../../core/geom.js';
import { TAU, clamp, lerp, smoothstep } from '../../core/math.js';
import { fbm, ridged } from '../../core/noise.js';
import { sampleGrid } from '../terrain.js';
import { W, cellIndex, viewShare } from './context.js';
import { curtainsOf, doorsOf, floorAt, layRiver, onRamp, sheerAt, strayed } from './damvalley.js';
import { everyCell } from './grid.js';
import { commitObstacle, makeObstacle } from './place.js';

/** Two distances flow into one: where both are near their edge the corner between them is rounded. */
function joined(a, b, k) {
  const t = clamp(0.5 + (b - a) / (2 * k), 0, 1);
  return lerp(b, a, t) - k * t * (1 - t);
}

/** How far (x, y) lies outside the floor, into the rock. */
function edgeAt({ seed }, { ways, rooms = [], rocks, wander = V.wander, join = V.join }, gates, x, y) {
  let d = Infinity, rock = Infinity;
  for (const way of ways) {
    for (let i = 1; i < way.length; i++) {
      const to = taperDist(x, y, way[i - 1], way[i]);
      d = d === Infinity ? to : joined(d, to, join);
    }
  }
  for (const [[rx, ry], r] of rooms) d = joined(d, Math.hypot(x - rx, y - ry) - r, join);
  for (const line of rocks) for (let i = 1; i < line.length; i++) rock = Math.min(rock, taperDist(x, y, line[i - 1], line[i]));
  const { scale, amount, calm } = wander, near = Math.min(...gates.map((g) => Math.hypot(x - g.x, y - g.y)));
  const bends = smoothstep(...calm, near) * ((fbm(x / scale[0], y / scale[0], seed + 201, 2) - 0.5) * amount[0]) + smoothstep(calm[0] * 0.6, calm[1], near) * (fbm(x / scale[1], y / scale[1], seed + 203, 2) - 0.5) * amount[1];
  return Math.max(d + bends, -rock + bends * 0.4, ...gates.map((g) => spurAt(g, x, y)));
}

/** From both sides a spur of rock runs up to a door. */
function spurAt(g, x, y) {
  const S = V.spur, u = Math.abs(alongGate(g, x, y)), v = Math.abs(behindGate(g, x, y));
  return Math.min(u - g.half - S.beside, S.reach - u) - Math.max(0, v - S.deep) * S.taper;
}

/** Lays the floor out over the grid and the river on it. */
export function* planValley(ctx) {
  const { valley, canyon, stronghold } = ctx.recipe.special ?? {}, def = valley ?? canyon;
  if (!def) return;
  const gates = stronghold ? doorsOf(ctx) : [], d = new Float32Array(ctx.height.length);
  ctx.valley = { d, def, gates, curtains: curtainsOf(ctx, gates) };
  yield* everyCell(ctx.grid, (i, x, y) => { d[i] = edgeAt(ctx, def, gates, x, y); });
  for (const course of def.rivers ?? []) layRiver(ctx, course);
}

/** The same in the canyon: a sheer face in layers with a ledge in it, and a flat top; farther and farther out it climbs on. */
function mesaAt({ seed }, M, x, y, d) {
  const m = fbm(x / M.scale, y / M.scale, seed + 231, 2), n = fbm(x / 170, y / 170, seed + 233, 2), rise = lerp(...M.rise, clamp(m * 1.7 - 0.35, 0, 1)), width = lerp(...M.width, n);
  const { at, deep } = M.ledge, into = Math.max(0, d - M.foot.reach), low = rise * at * smoothstep(0, 1, into / width), high = rise * (1 - at) * smoothstep(0, 1, (into - width - deep * n * 2) / width);
  const face = low + high, t = face / M.strata.step, layer = (Math.floor(t) + smoothstep(0.55, 1, t - Math.floor(t))) * M.strata.step, on = smoothstep(width * 2, width * 2 + 260, into);
  return M.foot.slope * Math.min(d, M.foot.reach) + lerp(face, layer, M.strata.share * (1 - on)) + (fbm(x / M.top.scale, y / M.top.scale, seed + 235, 3) - 0.5) * 2 * M.top.amp * on
    + ridged(x / 1100, y / 1100, seed + 237, 4) * M.far.amp * smoothstep(M.far.from, M.far.full, d);
}

/** Height of the walls over the floor, `d` into the rock. */
function wallAt(ctx, x, y, d) {
  if (ctx.valley.def.mesa) return mesaAt(ctx, ctx.valley.def.mesa, x, y, d);
  const { seed } = ctx, F = V.face, S = V.shoulder, R = V.ridge, G = V.gorge, n = fbm(x / F.scale, y / F.scale, seed + 211, 2), m = fbm(x / S.scale, y / S.scale, seed + 213, 2);
  const cliff = smoothstep(...F.cliff, n), rise = lerp(...F.rise, clamp(m * 1.6 - 0.3, 0, 1)), width = lerp(F.width[1], F.width[0], cliff);
  const face = rise * smoothstep(0, 1, (d - V.foot.reach * 0.5) / width), t = face / V.strata.step, layer = (Math.floor(t) + smoothstep(0.55, 1, t - Math.floor(t))) * V.strata.step;
  const view = viewShare(ctx, x, y, CAPITAL.gap.land), up = Math.max(0, d - S.from);
  let z = V.foot.slope * Math.min(d, V.foot.reach) + lerp(face, layer, V.strata.share * cliff);
  z += (Math.min(up * lerp(...S.slope, m), S.most) + ridged(x / R.scale, y / R.scale, seed + 215, 4) * R.amp * smoothstep(R.from, R.full, d)) * view;
  const C = V.crags;
  z += (ridged(x / C.scale[0], y / C.scale[0], seed + 217, 3) - 0.5) * C.amp[0] * smoothstep(60, 320, d) + (ridged(x / C.scale[1], y / C.scale[1], seed + 225, 3) - 0.5) * C.amp[1] * smoothstep(20, 130, d);
  for (const [ax, ay, bx, by, half] of ctx.valley.def.gullies) { // a side valley: what stands between its sides is low
    const off = taperDist(x, y, [ax, ay, half], [bx, by, half * 1.8]) + half + (fbm(x / 340, y / 340, seed + 223, 2) - 0.5) * half * 3.4;
    z *= lerp(0.2, 1, smoothstep(half * 0.2, half * 3.6, off));
  }
  const tight = smoothstep(G.from, G.full, y);
  return tight ? z + tight * G.rise * lerp(...G.uneven, fbm(x / G.scale, y / G.scale, seed + 227, 3)) * smoothstep(...G.reach, d) : z;
}

/** Ground at cell i, (x, y). */
export function valleyAt(ctx, i, x, y) {
  const d = ctx.valley.d[i], floor = floorAt(ctx, x, y, Math.max(0, d));
  return d > 0 ? floor + wallAt(ctx, x, y, d) + (ctx.valley.def.dam ? sheerAt(ctx, x, y, d) : 0) : floor;
}

/** The slopes keep their steepness: the clamp inside the arena is for ground that is walked on. */
export function lockWalls(ctx) {
  if (ctx.valley) for (let i = 0; i < ctx.lock.length; i++) if (ctx.valley.d[i] > 0) ctx.lock[i] = 1;
}

/** How steep the ground is at cell i. */
const slopeAt = ({ grid: g, height: H }, i) => Math.hypot(H[i + 1] - H[i - 1], H[i + g.cols] - H[i - g.cols]) / (2 * g.cell);

/** Bare rock on the faces, scree at their feet, gravel along the water. */
export function* paintValley(ctx) {
  if (!ctx.valley) return;
  const g = ctx.grid, S = ctx.surface, P = V.paint, { rock, gravel, [ctx.valley.def.ground ?? 'snow']: snow } = SURFACE_ID;
  yield* everyCell(g, (i, x, y) => {
    const c = i % g.cols, r = (i / g.cols) | 0;
    if (c < 1 || r < 1 || c > g.cols - 2 || r > g.rows - 2 || ctx.wclass[i] >= W.SHALLOW) return;
    const slope = slopeAt(ctx, i), n = fbm(x / 120, y / 120, ctx.seed + 219, 3);
    if (ctx.valley.d[i] > -10) S[i] = slope > P.face + (n - 0.5) * 0.5 ? rock : slope > P.foot + (n - 0.5) * 0.3 ? gravel : snow;
    else if (ctx.wclass[i] === W.BANK) S[i] = n < P.gravel ? gravel : snow;
  });
}

/** May a tree stand at (x, y)? On the shoulders, not on the faces, and only a few on the floor. */
export function wooded(ctx, x, y) {
  const i = cellIndex(ctx, x, y);
  if (i < 0) return true;
  const d = ctx.valley.d[i];
  return d > V.foot.reach ? slopeAt(ctx, i) < V.paint.woods : d > -90 && d < 10 && fbm(x / 210, y / 210, ctx.seed + 221, 2) > 0.56;
}

/** Is (x, y) in the rock of a canyon, where nobody gets to? */
export function onRock(ctx, x, y) {
  if (!ctx.valley?.def.mesa) return false;
  const i = cellIndex(ctx, x, y);
  return i < 0 || ctx.valley.d[i] > -20;
}

/** What may stand on the rock above the canyon. */
const WILD = new Set(['tree', 'rock', 'boulder', 'bush', 'spire', 'grass', 'stump', 'log', 'root', 'resin', 'vine', 'shroud']);

/** No machine walks up the walls: circles of rock that are not drawn, close along their feet and wide apart farther in. Broken stone along the foot. */
export function closeWalls(ctx) {
  if (!ctx.valley) return;
  const { rng, w, h } = ctx, B = V.block, group = ctx.groupSeq++, at = (x, y) => { const i = cellIndex(ctx, x, y); return i < 0 ? Infinity : ctx.valley.d[i]; };
  const { dam, mesa } = ctx.valley.def, edge = mesa?.closed ?? B.from; // in the canyon the scree is ground for machines too
  const put = (x, y, r, style = 'brow') => ctx.fixed.add(commitObstacle(ctx, makeObstacle(ctx, 'crag', { x, y, r, group, height: 400, shots: false, style })));
  const [from, r, step] = B.deep, close = from + step * Math.SQRT1_2 - B.r; // from there on the wide ones leave no hole
  for (let y = -B.margin; y < h + B.margin; y += B.step) for (let x = -B.margin; x < w + B.margin; x += B.step) {
    const d = at(x, y);
    if (d > edge && d < close) put(x, y, B.r);
  }
  for (let y = -B.margin; y < h + B.margin + step; y += step) for (let x = -B.margin; x < w + B.margin + step; x += step) if (at(x, y) >= from) put(x, y, r);
  if (mesa) { // nobody has ever built up there
    ctx.obstacles = ctx.obstacles.filter((o) => at(o.x, o.y) < 12 + Math.min(o.r ?? 40, 40) || WILD.has(o.kind) || o.kind === 'crag');
    ctx.decor = ctx.decor.filter((d) => at(d.x, d.y) < 10 || WILD.has(d.kind));
  }
  for (const [a, b] of ctx.valley.curtains) { // whatever comes flying: over its crest nobody gets, wherever it is seen to stand higher than anybody jumps
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / V.curtain.core);
    for (let k = 0; k <= n; k++) {
      const [x, y] = strayed(ctx, lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n), -1);
      if (sampleGrid(ctx.hgrid, x, y) - floorAt(ctx, x, y) > V.curtain.seen) put(x, y, V.curtain.core, 'sheer');
    }
  }
  if (dam) ctx.fixed.add(commitObstacle(ctx, makeObstacle(ctx, 'dam', { x: dam.x, y: dam.y, rot: -Math.PI / 2, group })));
  const S = V.stones, [sx, sy] = ctx.anchors.player;
  for (let y = -200; y < h + 200; y += S.every) for (let x = -200; x < w + 200; x += S.every) {
    const px = x + rng.range(-0.5, 0.5) * S.every, py = y + rng.range(-0.5, 0.5) * S.every, d = at(px, py), size = rng.range(...S.r);
    if (d < S.off[0] || d > S.off[1] || !rng.chance(0.5) || Math.hypot(px - sx, py - sy) < MAP_RULES.startClear + size || (dam && onRamp(ctx, px, py, size))) continue;
    commitObstacle(ctx, makeObstacle(ctx, 'rock', { x: px, y: py, r: size, rot: rng.next() * TAU, height: size * rng.range(0.7, 1.4), style: dam ? 'granite' : ctx.biome.nature.rock, group }));
  }
}

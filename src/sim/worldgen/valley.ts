import type { Context, Door, Valley } from './types.ts';
// The valley below the dam (recipe.special.valley; the defence's; what only it has: damvalley.ts) and the canyon of the nests (special.canyon, config/missions/canyon.ts; it has neither river nor dam, and mesas for
// mountains): a floor where the ways run (the config says where), and from its edge cliffs, scree and wooded shoulders up into the mountains, in the arena as well as outside.
// ctx.valley.d: for every cell how far it lies from the edge of the floor into the rock (less than 0: on the floor). No machine walks up there: circles of rock (`crag`) that nobody sees stand in the slopes.
// The player is stopped by the slope itself (map.steep), and may get about on top of the rock.
import { CAPITAL } from '../../config/world/capital.ts';
import { SURFACE_ID } from '../../config/world/catalog.ts';
import { MAP_RULES } from '../../config/world/maps.ts';
import { VALLEY } from '../../config/missions/valley.ts';
import { alongGate, behindGate } from '../../core/world/gate.ts';
import { taperDist } from '../../core/geom.ts';
import { TAU, clamp, lerp, smoothstep } from '../../core/math.ts';
import { fbm, ridged } from '../../core/noise.ts';
import { sampleGrid } from '../terrain.ts';
import { WATER_CLASS, cellIndex, viewShare } from './context.ts';
import { curtainsOf, doorsOf, floorAt, layRiver, onRamp, sheerAt, strayed } from './damvalley.ts';
import { everyCell } from './grid.ts';
import { commitObstacle, makeObstacle } from './place.ts';

/** Two distances flow into one: where both are near their edge the corner between them is rounded. */
function joined(first: number, second: number, slot: number) {
  const progress = clamp(0.5 + (second - first) / (2 * slot), 0, 1);
  return lerp(second, first, progress) - slot * progress * (1 - progress);
}

/** How far (x, y) lies outside the floor, into the rock. */
function edgeAt({ seed }: Context, { ways, rooms = [], rocks, wander = VALLEY.wander, join = VALLEY.join }: Valley, gates: Door[], positionX: number, positionY: number) {
  let distance = Infinity, rock = Infinity;
  for (const way of ways) {
    for (let index = 1; index < way.length; index++) {
      const to = taperDist(positionX, positionY, way[index - 1], way[index]);
      distance = distance === Infinity ? to : joined(distance, to, join);
    }
  }
  for (const [[rx, ry], radius] of rooms) distance = joined(distance, Math.hypot(positionX - rx, positionY - ry) - radius, join);
  for (const line of rocks) for (let index = 1; index < line.length; index++) rock = Math.min(rock, taperDist(positionX, positionY, line[index - 1], line[index]));
  const { scale, amount, calm } = wander, near = Math.min(...gates.map((door) => Math.hypot(positionX - door.x, positionY - door.y)));
  const bends = smoothstep(...calm, near) * ((fbm(positionX / scale[0], positionY / scale[0], seed + 201, 2) - 0.5) * amount[0]) + smoothstep(calm[0] * 0.6, calm[1], near) * (fbm(positionX / scale[1], positionY / scale[1], seed + 203, 2) - 0.5) * amount[1];
  return Math.max(distance + bends, -rock + bends * 0.4, ...gates.map((door) => spurAt(door, positionX, positionY)));
}

/** From both sides a spur of rock runs up to a door. */
function spurAt(door: Door, positionX: number, positionY: number) {
  const SPUR = VALLEY.spur, offsetX = Math.abs(alongGate(door, positionX, positionY)), offsetY = Math.abs(behindGate(door, positionX, positionY));
  return Math.min(offsetX - door.half - SPUR.beside, SPUR.reach - offsetX) - Math.max(0, offsetY - SPUR.deep) * SPUR.taper;
}

/** Lays the floor out over the grid and the river on it. */
export function* planValley(context: Context) {
  const { valley, canyon, stronghold } = context.recipe.special ?? {}, def: Valley | undefined = valley ?? canyon;
  if (!def) return;
  const gates = stronghold ? doorsOf(context) : [], data = new Float32Array(context.height.length);
  context.valley = { d: data, def, gates, curtains: curtainsOf(context, gates) };
  yield* everyCell(context.grid, (index, positionX, positionY) => { data[index] = edgeAt(context, def, gates, positionX, positionY); });
  for (const course of def.rivers ?? []) layRiver(context, course);
}

/** The same in the canyon: a sheer face in layers with a ledge in it, and a flat top; farther and farther out it climbs on. */
function mesaAt({ seed }: Context, mesa: NonNullable<Valley['mesa']>, positionX: number, positionY: number, distance: number) {
  const middle = fbm(
    positionX / mesa.scale, positionY / mesa.scale, seed + 231, 2
  ), count = fbm(positionX / 170, positionY / 170, seed + 233, 2), rise = lerp(...mesa.rise, clamp(middle * 1.7 - 0.35, 0, 1)), width = lerp(...mesa.width, count);
  const { at, deep } = mesa.ledge, into = Math.max(0, distance - mesa.foot.reach), low = rise * at * smoothstep(0, 1, into / width), high = rise * (1 - at) * smoothstep(0, 1, (into - width - deep * count * 2) / width);
  const face = low + high, progress = face / mesa.strata.step, layer = (Math.floor(progress) + smoothstep(0.55, 1, progress - Math.floor(progress))) * mesa.strata.step, on = smoothstep(width * 2, width * 2 + 260, into);
  return mesa.foot.slope * Math.min(distance, mesa.foot.reach) + lerp(face, layer, mesa.strata.share * (1 - on)) + (fbm(
    positionX / mesa.top.scale, positionY / mesa.top.scale, seed + 235, 3
  ) - 0.5) * 2 * mesa.top.amp * on
    + ridged(positionX / 1100, positionY / 1100, seed + 237, 4) * mesa.far.amp * smoothstep(mesa.far.from, mesa.far.full, distance);
}

/** Height of the walls over the floor, `d` into the rock. */
function wallAt(context: Context, positionX: number, positionY: number, distance: number) {
  if (context.valley!.def.mesa) return mesaAt(context, context.valley!.def.mesa, positionX, positionY, distance);
  const { seed } = context, FACE = VALLEY.face, SHOULDER = VALLEY.shoulder, RIDGE = VALLEY.ridge, GORGE = VALLEY.gorge, count = fbm(
    positionX / FACE.scale, positionY / FACE.scale, seed + 211, 2
  ), middle = fbm(positionX / SHOULDER.scale, positionY / SHOULDER.scale, seed + 213, 2);
  const cliff = smoothstep(...FACE.cliff, count), rise = lerp(...FACE.rise, clamp(middle * 1.6 - 0.3, 0, 1)), width = lerp(FACE.width[1], FACE.width[0], cliff);
  const face = rise * smoothstep(0, 1, (distance - VALLEY.foot.reach * 0.5) / width), progress = face / VALLEY.strata.step, layer = (Math.floor(progress) + smoothstep(0.55, 1, progress - Math.floor(progress))) * VALLEY.strata.step;
  const view = viewShare(context, positionX, positionY, CAPITAL.gap.land), up = Math.max(0, distance - SHOULDER.from);
  let height = VALLEY.foot.slope * Math.min(distance, VALLEY.foot.reach) + lerp(face, layer, VALLEY.strata.share * cliff);
  height += (Math.min(up * lerp(...SHOULDER.slope, middle), SHOULDER.most) + ridged(
    positionX / RIDGE.scale, positionY / RIDGE.scale, seed + 215, 4
  ) * RIDGE.amp * smoothstep(RIDGE.from, RIDGE.full, distance)) * view;
  const CRAGS = VALLEY.crags;
  height += (ridged(
    positionX / CRAGS.scale[0], positionY / CRAGS.scale[0], seed + 217, 3
  ) - 0.5) * CRAGS.amp[0] * smoothstep(60, 320, distance) + (ridged(positionX / CRAGS.scale[1], positionY / CRAGS.scale[1], seed + 225, 3) - 0.5) * CRAGS.amp[1] * smoothstep(20, 130, distance);
  for (const [ax, ay, bx, by, half] of context.valley!.def.gullies!) { // a side valley: what stands between its sides is low
    const off = taperDist(positionX, positionY, [ax, ay, half], [bx, by, half * 1.8]) + half + (fbm(positionX / 340, positionY / 340, seed + 223, 2) - 0.5) * half * 3.4;
    height *= lerp(0.2, 1, smoothstep(half * 0.2, half * 3.6, off));
  }
  const tight = smoothstep(GORGE.from, GORGE.full, positionY);
  return tight ? height + tight * GORGE.rise * lerp(...GORGE.uneven, fbm(positionX / GORGE.scale, positionY / GORGE.scale, seed + 227, 3)) * smoothstep(...GORGE.reach, distance) : height;
}

/** Ground at cell i, (x, y). */
export function valleyAt(context: Context, index: number, positionX: number, positionY: number) {
  const distance = context.valley!.d[index], floor = floorAt(context, positionX, positionY, Math.max(0, distance));
  return distance > 0 ? floor + wallAt(context, positionX, positionY, distance) + (context.valley!.def.dam ? sheerAt(context, positionX, positionY, distance) : 0) : floor;
}

/** The slopes keep their steepness: the clamp inside the arena is for ground that is walked on. */
export function lockWalls(context: Context) {
  if (context.valley) for (let index = 0; index < context.lock.length; index++) if (context.valley!.d[index] > 0) context.lock[index] = 1;
}

/** How steep the ground is at cell i. */
const slopeAt = ({ grid: layout, height: heights }: Context, index: number) => Math.hypot(
  heights[index + 1] - heights[index - 1], heights[index + layout.cols] - heights[index - layout.cols]
) / (2 * layout.cell);

/** Bare rock on the faces, scree at their feet, gravel along the water. */
export function* paintValley(context: Context) {
  if (!context.valley) return;
  const layout = context.grid, surfaces = context.surface, PAINT = VALLEY.paint, { rock, gravel, [context.valley!.def.ground ?? 'snow']: snow } = SURFACE_ID;
  yield* everyCell(layout, (index, positionX, positionY) => {
    const column = index % layout.cols, row = (index / layout.cols) | 0;
    if (column < 1 || row < 1 || column > layout.cols - 2 || row > layout.rows - 2 || context.wclass[index] >= WATER_CLASS.SHALLOW) return;
    const slope = slopeAt(context, index), count = fbm(positionX / 120, positionY / 120, context.seed + 219, 3);
    if (context.valley!.d[index] > -10) surfaces[index] = slope > PAINT.face + (count - 0.5) * 0.5 ? rock : slope > PAINT.foot + (count - 0.5) * 0.3 ? gravel : snow;
    else if (context.wclass[index] === WATER_CLASS.BANK) surfaces[index] = count < PAINT.gravel ? gravel : snow;
  });
}

/** May a tree stand at (x, y)? On the shoulders, not on the faces, and only a few on the floor. */
export function wooded(context: Context, positionX: number, positionY: number) {
  const index = cellIndex(context, positionX, positionY);
  if (index < 0) return true;
  const distance = context.valley!.d[index];
  return distance > VALLEY.foot.reach ? slopeAt(context, index) < VALLEY.paint.woods : distance > -90 && distance < 10 && fbm(positionX / 210, positionY / 210, context.seed + 221, 2) > 0.56;
}

/** Is (x, y) in the rock of a canyon, where nobody gets to? */
export function onRock(context: Context, positionX: number, positionY: number) {
  if (!context.valley?.def.mesa) return false;
  const index = cellIndex(context, positionX, positionY);
  return index < 0 || context.valley!.d[index] > -20;
}

/** What may stand on the rock above the canyon. */
const WILD = new Set(['tree', 'rock', 'boulder', 'bush', 'spire', 'grass', 'stump', 'log', 'root', 'resin', 'vine', 'shroud']);

/** No machine walks up the walls: circles of rock that are not drawn, close along their feet and wide apart farther in. Broken stone along the foot. */
export function closeWalls(context: Context) {
  if (!context.valley) return;
  const { rng, w: width, h: height } = context, BLOCK = VALLEY.block, group = context.groupSeq++, at = (positionX: number, positionY: number) => { const index = cellIndex(context, positionX, positionY); return index < 0 ? Infinity : context.valley!.d[index]; };
  const { dam, mesa } = context.valley!.def, edge = mesa?.closed ?? BLOCK.from; // in the canyon the scree is ground for machines too
  const put = (positionX: number, positionY: number, row: number, style: string = 'brow') => context.fixed.add(commitObstacle(
    context,
    makeObstacle(context, 'crag', { x: positionX, y: positionY, r: row, group, height: 400, shots: false, style })
  ));
  const [from, radius, step] = BLOCK.deep, close = from + step * Math.SQRT1_2 - BLOCK.r; // from there on the wide ones leave no hole
  for (let positionY = -BLOCK.margin; positionY < height + BLOCK.margin; positionY += BLOCK.step) for (let positionX = -BLOCK.margin; positionX < width + BLOCK.margin; positionX += BLOCK.step) {
    const distance = at(positionX, positionY);
    if (distance > edge && distance < close) put(positionX, positionY, BLOCK.r);
  }
  for (let positionY = -BLOCK.margin; positionY < height + BLOCK.margin + step; positionY += step) for (let positionX = -BLOCK.margin; positionX < width + BLOCK.margin + step; positionX += step) if (at(positionX, positionY) >= from) put(positionX, positionY, radius);
  if (mesa) { // nobody has ever built up there
    context.obstacles = context.obstacles.filter((scenery) => at(scenery.x, scenery.y) < 12 + Math.min(scenery.r ?? 40, 40) || WILD.has(scenery.kind) || scenery.kind === 'crag');
    context.decor = context.decor.filter((decor) => at(decor.x, decor.y) < 10 || WILD.has(decor.kind));
  }
  for (const [values, otherValues] of context.valley!.curtains) { // whatever comes flying: over its crest nobody gets, wherever it is seen to stand higher than anybody jumps
    const count = Math.ceil(Math.hypot(otherValues[0] - values[0], otherValues[1] - values[1]) / VALLEY.curtain.core);
    for (let slot = 0; slot <= count; slot++) {
      const [positionX, positionY] = strayed(context, lerp(values[0], otherValues[0], slot / count), lerp(values[1], otherValues[1], slot / count), -1);
      if (sampleGrid(context.hgrid, positionX, positionY) - floorAt(context, positionX, positionY) > VALLEY.curtain.seen) put(positionX, positionY, VALLEY.curtain.core, 'sheer');
    }
  }
  if (dam) context.fixed.add(commitObstacle(context, makeObstacle(context, 'dam', { x: dam.x, y: dam.y, rot: -Math.PI / 2, group })));
  const STONES = VALLEY.stones, [sx, sy] = context.anchors.player;
  for (let positionY = -200; positionY < height + 200; positionY += STONES.every) for (let positionX = -200; positionX < width + 200; positionX += STONES.every) {
    const px = positionX + rng.range(-0.5, 0.5) * STONES.every, py = positionY + rng.range(-0.5, 0.5) * STONES.every, distance = at(px, py), size = rng.range(...STONES.r);
    if (distance < STONES.off[0] || distance > STONES.off[1] || !rng.chance(0.5) || Math.hypot(px - sx, py - sy) < MAP_RULES.startClear + size || (dam && onRamp(context, px, py, size))) continue;
    commitObstacle(context, makeObstacle(
      context, 'rock',
      { x: px, y: py, r: size, rot: rng.next() * TAU, height: size * rng.range(0.7, 1.4), style: dam ? 'granite' : context.biome.nature.rock, group }
    ));
  }
}

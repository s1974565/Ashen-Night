import type { Context, Door, Valley } from './types.ts';
// The valley below the dam (recipe.special.valley; the defence's; what only it has: damvalley.ts) and the canyon of the nests (special.canyon, config/missions/canyon.ts; it has neither river nor dam, and mesas for
// mountains): a floor where the ways run (the config says where), and from its edge cliffs, scree and wooded shoulders up into the mountains, in the arena as well as outside.
// ctx.valley.d: for every cell how far it lies from the edge of the floor into the rock (less than 0: on the floor). No machine walks up there: circles of rock (`crag`) that nobody sees stand in the slopes.
// The player is stopped by the slope itself (map.steep), and may get about on top of the rock.
import { PLAYER } from '../../config/game.ts';
import { CAPITAL } from '../../config/world/capital.ts';
import { SURFACE_ID } from '../../config/world/catalog.ts';
import { MAP_RULES } from '../../config/world/maps.ts';
import { VALLEY } from '../../config/missions/valley.ts';
import { alongGate, behindGate } from '../../core/world/gate.ts';
import { taperDist } from '../../core/geom.ts';
import { TAU, clamp, lerp, smoothstep } from '../../core/math.ts';
import { fbm, ridged } from '../../core/noise.ts';
import { sampleGrid } from '../terrain.ts';
import { MASK, WATER_CLASS, cellIndex, viewShare } from './context.ts';
import { curtainsOf, doorsOf, floorAt, layRiver, onRamp, sheerAt, strayed } from './damvalley.ts';
import { everyCell, stampSegment, stampShape } from './grid.ts';
import { occNear } from './occupancy.ts';
import { addDecor, canPlace, commitObstacle, makeObstacle, shapeGap } from './place.ts';
import { frame } from './settlements/common.ts';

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
  let edge = Math.max(distance + bends, -rock + bends * 0.4);
  const { spur, hills: { apron } } = VALLEY;
  for (const door of gates) {
    const u = Math.abs(alongGate(door, positionX, positionY)), v = behindGate(door, positionX, positionY);
    const ridge = Math.min(u - door.half - spur.beside, spur.reach - u) - Math.max(0, Math.abs(v) - spur.deep) * spur.taper;
    const court = Math.max(u - door.half - apron.beside, -v - apron.front, v - apron.back);
    edge = Math.min(Math.max(edge, ridge), court);
  }
  return edge;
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
  const cliff = mesa.foot.slope * Math.min(distance, mesa.foot.reach) + lerp(face, layer, mesa.strata.share * (1 - on)) + (fbm(
    positionX / mesa.top.scale, positionY / mesa.top.scale, seed + 235, 3
  ) - 0.5) * 2 * mesa.top.amp * on
    + ridged(positionX / 1100, positionY / 1100, seed + 237, 4) * mesa.far.amp * smoothstep(mesa.far.from, mesa.far.full, distance);
  // A walkable shelf wraps behind the northern nests, below the outer cliff.
  const ridge = mesa.northRidge;
  const blend = smoothstep(...ridge.blend, positionY) * (1 - smoothstep(...ridge.rim, positionY));
  if (!blend) return cliff;
  const crest = lerp(...ridge.height, middle) * smoothstep(0, ridge.climb, distance);
  const dip = ridge.drop * smoothstep(ridge.climb, ridge.climb * 1.5, distance);
  return lerp(cliff, crest - dip, blend);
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
  const rock = distance > 0 ? wallAt(context, positionX, positionY, distance) : 0;
  const ridge = context.valley!.def.dam ? sheerAt(context, positionX, positionY, distance) : 0;
  if (ridge > 0) context.lock[index] = 1;
  return floor + rock + ridge;
}

/** The slopes keep their steepness: the clamp inside the arena is for ground that is walked on. */
export function lockWalls(context: Context) {
  if (!context.valley) return;
  const { d, def } = context.valley;
  for (let index = 0; index < context.lock.length; index++) if (d[index] > 0) context.lock[index] = 1;

  // Grade the canyon floor before roads are laid. The approaches share the usual slope limit.
  for (const { at: [x, y], flat, rise, skirt } of def.terraces ?? []) {
    const level = sampleGrid(context.hgrid, x, y) + rise;
    stampShape(context.grid, x, y, 0, 0, 0, flat, skirt, (index, distance) => {
      // Raise the foot of the cliff with the terrace without shaving off its face.
      const ground = context.height[index];
      if (d[index] <= 0 || ground < level) context.height[index] = lerp(level, ground, smoothstep(0, skirt, distance));
    });
  }
  // Old furrows catch the ash. Cut them before the road and farm pads are graded.
  for (const lot of def.lots ?? []) {
    if (!('furrows' in lot)) continue;
    const at = frame(lot.at[0], lot.at[1], lot.rot), { rows, half, width, depth } = lot.furrows;
    for (const row of rows) {
      stampSegment(context.grid, ...at(-half, row), ...at(half, row), width, (index, distance) => {
        context.height[index] -= depth * (1 - smoothstep(0, width, distance));
      });
    }
  }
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

/** Dress the benches after the abandoned farm and the scree have settled. Leave the tracks clear. */
function dressLots(context: Context, lots: NonNullable<Valley['lots']>) {
  for (const { at: [cx, cy], rot, hw, hh, surface, remnants } of lots) {
    const at = frame(cx, cy, rot);
    stampShape(context.grid, cx, cy, rot, hw, hh, 0, 0, index => {
      if (!context.lock[index] && !(context.mask[index] & (MASK.ROAD | MASK.PAVED))) context.surface[index] = SURFACE_ID[surface];
    });
    for (const [kind, along, across, scale] of remnants) {
      const [x, y] = at(along, across), r = (kind === 'boards' ? 50 : 22) * scale;
      if (onRock(context, x, y) || !canPlace(context, { kind, shape: 'circle', x, y, r }, { gap: 0 })) continue;
      addDecor(context, kind, x, y, rot, { scale });
    }
  }
}

/** Cut benches into the inner rock after the woods have been seeded. Follow the
 * wandering foot of each mesa, leaving both the routes below and the outer rim alone. */
function cutBenches(context: Context, mesa: NonNullable<Valley['mesa']>) {
  const { benches, foot } = mesa, { at: [cx, cy], hw, hh, blend, pitch, lip } = benches;
  const { height, grid: { cols, cell, x0, y0 } } = context, { d } = context.valley!;
  stampShape(context.grid, cx, cy, 0, hw, hh, 0, blend, (index, edge) => {
    const depth = d[index] - foot.reach;
    if (depth <= 0) return;
    const x = x0 + index % cols * cell, y = y0 + Math.floor(index / cols) * cell;
    const rim = Math.hypot(x - benches.pass[0], y - benches.pass[1]) - benches.rim;
    if (rim <= 0) return;
    // Jump the first lip from the scree. The upper steps have weathered into ramps.
    const climb = Math.max(0, depth - benches.landing);
    const step = Math.floor(climb / pitch), across = climb - step * pitch;
    const layers = step + smoothstep(0, benches.ramp, across);
    const rise = lerp(...lip, fbm(x / mesa.top.scale, y / mesa.top.scale, context.seed + 235, 3));
    const top = foot.reach * foot.slope + rise + climb * benches.grade + layers * benches.step;
    const cut = smoothstep(0, blend, rim) * smoothstep(blend, 0, edge);
    if (height[index] > top) height[index] = lerp(height[index], top, cut);
  });
}

/** No machine walks up the walls: circles of rock that are not drawn, close along their feet and wide apart farther in. Broken stone along the foot. */
export function closeWalls(context: Context) {
  if (!context.valley) return;
  const { rng, w: width, h: height } = context, BLOCK = VALLEY.block, group = context.groupSeq++, at = (positionX: number, positionY: number) => { const index = cellIndex(context, positionX, positionY); return index < 0 ? Infinity : context.valley!.d[index]; };
  const { dam, mesa } = context.valley!.def, edge = mesa?.closed ?? BLOCK.from; // in the canyon the scree is ground for machines too
  const put = (x: number, y: number, radius: number, crest?: number) => context.fixed.add(commitObstacle(
    context,
    makeObstacle(context, 'crag', { x, y, r: radius, group, height: 400, shots: false, crest, style: crest === undefined ? 'brow' : 'sheer' })
  ));
  const [from, radius, step] = BLOCK.deep, close = from + step * Math.SQRT1_2 - BLOCK.r; // from there on the wide ones leave no hole
  for (let positionY = -BLOCK.margin; positionY < height + BLOCK.margin; positionY += BLOCK.step) for (let positionX = -BLOCK.margin; positionX < width + BLOCK.margin; positionX += BLOCK.step) {
    const distance = at(positionX, positionY);
    if (distance > edge && distance < close) put(positionX, positionY, BLOCK.r);
  }
  for (let positionY = -BLOCK.margin; positionY < height + BLOCK.margin + step; positionY += step) for (let positionX = -BLOCK.margin; positionX < width + BLOCK.margin + step; positionX += step) if (at(positionX, positionY) >= from) put(positionX, positionY, radius);
  if (mesa) { // nobody has ever built up there
    cutBenches(context, mesa);
    context.obstacles = context.obstacles.filter((scenery) => at(scenery.x, scenery.y) < 12 + Math.min(scenery.r ?? 40, 40) || WILD.has(scenery.kind) || scenery.kind === 'crag');
    context.decor = context.decor.filter((decor) => at(decor.x, decor.y) < 10 || WILD.has(decor.kind));
  }
  for (const [start, end] of context.valley.curtains) {
    const count = Math.ceil(Math.hypot(end[0] - start[0], end[1] - start[1]) / VALLEY.curtain.core);
    for (let slot = 0; slot <= count; slot++) {
      const [x, y] = strayed(context, lerp(start[0], end[0], slot / count), lerp(start[1], end[1], slot / count), -1);
      const crest = sampleGrid(context.hgrid, x, y);
      if (crest - floorAt(context, x, y) > VALLEY.curtain.seen) put(x, y, VALLEY.curtain.core, crest);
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
  if (context.valley.def.lots) dressLots(context, context.valley.def.lots);
}

/** Fit the tunnel faces against the finished cliff, after the roads and outposts have settled. */
export function placeGalleries(context: Context) {
  const galleries = context.valley?.def.galleries;
  if (!galleries) return;
  const { from, to, step, inset, half, depth, apron } = galleries, { probe, walk } = PLAYER.slope;
  for (const { at: [cx, cy], face, offsets, style, scale } of galleries.sites) {
    const road = frame(cx, cy, face), span = half * scale;
    const foot = (across: number) => {
      for (let depth = from; depth <= to; depth += step) {
        const high = sampleGrid(context.hgrid, ...road(-depth - probe, across));
        const low = sampleGrid(context.hgrid, ...road(-depth + probe, across));
        if (high - low > 2 * probe * walk) return depth;
      }
    };
    let best: { x: number; y: number; rot: number; cost: number } | undefined;
    for (const offset of offsets) {
      // Turn the front along the contour. Prefer a level sill with a clear approach.
      const left = foot(offset - span), middle = foot(offset), right = foot(offset + span);
      if (left === undefined || middle === undefined || right === undefined) continue;
      const rot = face + Math.atan2(right - left, 2 * span);
      const [x, y] = road(-middle - inset, offset), local = frame(x, y, rot);
      const [ax, ay] = local(apron / 2, 0), sill = sampleGrid(context.hgrid, x, y);
      const entry = { shape: 'box' as const, x: ax, y: ay, rot, hw: apron / 2, hh: span };
      let cost = Math.abs(left + right - 2 * middle);
      occNear(context.occ, entry, 0, obstacle => {
        if (obstacle.kind === 'crag' || shapeGap(entry, obstacle) >= 0) return;
        // Low scree is part of the blockage. Avoid rocks that obscure the arch.
        const top = sampleGrid(context.hgrid, obstacle.x, obstacle.y) + obstacle.height;
        const across = Math.abs((obstacle.y - y) * Math.cos(rot) - (obstacle.x - x) * Math.sin(rot));
        cost += Math.max(0, top - sill) * Math.max(0, 1 - across / span);
      });
      if (!best || cost < best.cost) best = { x, y, rot, cost };
    }
    if (!best) continue;
    const { x, y, rot } = best;
    const base = sampleGrid(context.hgrid, x, y), height = galleries.height * scale;
    const mouth = makeObstacle(context, 'wall', {
      x, y, rot, style, hw: depth * scale, hh: span, height, crest: base + height, group: context.groupSeq++,
    });
    mouth.base = base;
    context.fixed.add(commitObstacle(context, mouth));
  }
}

// Top-down drawing of a map (docs/ARCHITECTURE.md "Map"), shared by the free-play / prep preview and the HUD radar.
// Two layers: `base` (hill-shaded ground, water, roads, bridges; never changes) and `things` (obstacles and rubble; patched
// where something collapsed). Anchors are drawn by the caller in screen space so text stays upright.
import { BREACH } from '../config/missions/breach.ts';
import { SURFACE } from '../config/world/catalog.ts';
import { DEFENCE } from '../config/missions/defence.ts';
import { BASES, GARRISON } from '../config/combat/swarm.ts';
import { MAPVIEW } from '../config/presentation/ui.ts';
import { besideGate } from '../core/world/gate.ts';
import { angleTo, clamp, lerp } from '../core/math.ts';
import { strays } from '../core/world/roof.ts';
import { part, runNow } from '../core/tasks.ts';
import { mapColors } from '../theme/canvas.ts';
import { paintBlip, paintFront, paintPointer, paintReach, paintSpan } from './blips.ts';
import type { GameMap, Obstacle, Prop } from '../sim/terrain.ts';
import type { Blip } from './blips.ts';

type Brush = CanvasRenderingContext2D;
type Axis = (position: number) => number;
type ToScreen = (pointX: number, pointY: number) => [number, number];
type Anchor = readonly [number, number, ...unknown[]];
type Glyph = (point: Anchor | undefined, look: Blip) => void;
type Test = (pointX: number, pointY: number) => boolean;
interface View { k: number; x0: number; y0: number; W: number; H: number; shadows: boolean; toX: Axis; toY: Axis }
export type MapLayers = ReturnType<typeof buildMapLayers> extends Generator<unknown, infer Layers> ? Layers : never;

const SURFACE_RGB = Float64Array.from(SURFACE.flatMap((id) => MAPVIEW.surface[id as keyof typeof MAPVIEW.surface] || MAPVIEW.surface.ash)); // r, g, b per surface id
const GROUP_OF = Object.fromEntries(Object.entries(MAPVIEW.groups).flatMap(([grid, kinds]) => kinds.map((scale) => [scale, grid])));

const makeCanvas = (arenaWidth: number, arenaHeight: number) => Object.assign(document.createElement('canvas'), { width: arenaWidth, height: arenaHeight });

/** Bilinear lookup along one axis of a grid, for n points at(i): lower cell index and blend share (terrain sampleGrid's edges). */
function axis(length: number, at: Axis, origin: number, cell: number, count: number) {
  const cells = new Int32Array(length), shares = new Float64Array(length);
  for (let columnIndex = 0; columnIndex < length; columnIndex++) {
    const position = clamp((at(columnIndex) - origin) / cell, 0, count - 1.001);
    cells[columnIndex] = Math.floor(position);
    shares[columnIndex] = position - cells[columnIndex];
  }
  return { cells, shares };
}

/**
 * Surface colours blended between cells so their edges do not show; `soft` averages four samples half a cell apart, which
 * softens patch edges when a cell covers several pixels. Returns row(j, rgb), which fills W colour triples.
 */
function surfaceSampler(grid: GameMap['surface'], pixelWidth: number, pixelHeight: number, toWorldX: Axis, toWorldY: Axis, soft: boolean) {
  const taps = soft ? [-grid.cell / 2, grid.cell / 2] : [0], share = 1 / taps.length ** 2;
  const xs = taps.map((offset) => axis(pixelWidth, (columnIndex) => toWorldX(columnIndex) + offset, grid.x0, grid.cell, grid.cols));
  const ys = taps.map((offset) => axis(pixelHeight, (rowIndex) => toWorldY(rowIndex) + offset, grid.y0, grid.cell, grid.rows));
  return function row(rowIndex: number, rgb: Float64Array) {
    rgb.fill(0);
    for (const ay of ys) {
      const base = ay.cells[rowIndex] * grid.cols, weightY = ay.shares[rowIndex], v1 = 1 - weightY;
      for (const { cells, shares } of xs) {
        for (let columnIndex = 0, channelIndex = 0; columnIndex < pixelWidth; columnIndex++) {
          const cellIndex = base + cells[columnIndex], weightX = shares[columnIndex], w00 = (1 - weightX) * v1, w10 = weightX * v1, w01 = (1 - weightX) * weightY, w11 = weightX * weightY;
          const northWest = grid.data[cellIndex] * 3, northEast = grid.data[cellIndex + 1] * 3, southWest = grid.data[cellIndex + grid.cols] * 3, southEast = grid.data[cellIndex + grid.cols + 1] * 3;
          for (let channel = 0; channel < 3; channel++, channelIndex++) {
            rgb[channelIndex] += (SURFACE_RGB[northWest + channel] * w00 + SURFACE_RGB[northEast + channel] * w10 + SURFACE_RGB[southWest + channel] * w01 + SURFACE_RGB[southEast + channel] * w11) * share;
          }
        }
      }
    }
  };
}

/** Ground heights at pixel centres; returns row(j, out), which fills W heights. dx, dy shift the samples (sim units). */
function heightSampler(grid: GameMap['height'], pixelWidth: number, pixelHeight: number, toWorldX: Axis, toWorldY: Axis, dx: number, dy: number) {
  const ax = axis(pixelWidth, (columnIndex) => toWorldX(columnIndex) + dx, grid.x0, grid.cell, grid.cols), ay = axis(pixelHeight, (rowIndex) => toWorldY(rowIndex) + dy, grid.y0, grid.cell, grid.rows);
  return function row(rowIndex: number, out: Float64Array) {
    const base = ay.cells[rowIndex] * grid.cols, weightY = ay.shares[rowIndex], heights = grid.data;
    for (let columnIndex = 0; columnIndex < pixelWidth; columnIndex++) {
      const cellIndex = base + ax.cells[columnIndex], weightX = ax.shares[columnIndex];
      out[columnIndex] = lerp(lerp(heights[cellIndex], heights[cellIndex + 1], weightX), lerp(heights[cellIndex + grid.cols], heights[cellIndex + grid.cols + 1], weightX), weightY);
    }
  };
}

/** Hill-shaded ground, a few pixel rows per step. */
function* paintGround(ctx: Brush, map: GameMap, view: View, soft: boolean) {
  const { k: scale, x0, y0, W: pixelWidth, H: pixelHeight } = view, { w: arenaWidth, h: arenaHeight } = map.arena, hg = map.height;
  const wx = (columnIndex: number) => x0 + (columnIndex + 0.5) / scale, wy = (rowIndex: number) => y0 + (rowIndex + 0.5) / scale;
  const rowsAtOnce = MAPVIEW.slice.rows, band = ctx.createImageData(pixelWidth, rowsAtOnce), px = band.data;
  const colours = surfaceSampler(map.surface, pixelWidth, pixelHeight, wx, wy, soft), rgb = new Float64Array(pixelWidth * 3);
  const [here, east, south] = [[0, 0], [hg.cell, 0], [0, hg.cell]].map(
    ([dx, dy]) => ({ row: heightSampler(hg, pixelWidth, pixelHeight, wx, wy, dx, dy), z: new Float64Array(pixelWidth) })
  );
  for (let rowIndex = 0; rowIndex < pixelHeight; rowIndex++) {
    const top = rowIndex - (rowIndex % rowsAtOnce);
    colours(rowIndex, rgb);
    for (const sample of [here, east, south]) sample.row(rowIndex, sample.z);
    const outsideY = wy(rowIndex) < 0 || wy(rowIndex) > arenaHeight;
    for (let columnIndex = 0, pixelIndex = (rowIndex - top) * pixelWidth * 4; columnIndex < pixelWidth; columnIndex++, pixelIndex += 4) {
      const elevation = here.z[columnIndex], pointX = wx(columnIndex);
      let lit = clamp(1 - (east.z[columnIndex] - elevation + (south.z[columnIndex] - elevation)) * MAPVIEW.shade, 0.55, 1.45) * (1 + clamp(elevation, 0, 900) * MAPVIEW.heightTint);
      if (outsideY || pointX < 0 || pointX > arenaWidth) lit *= MAPVIEW.outside;
      px[pixelIndex] = rgb[columnIndex * 3] * lit; px[pixelIndex + 1] = rgb[columnIndex * 3 + 1] * lit; px[pixelIndex + 2] = rgb[columnIndex * 3 + 2] * lit; px[pixelIndex + 3] = 255;
    }
    if (rowIndex - top < rowsAtOnce - 1 && rowIndex < pixelHeight - 1) continue;
    ctx.putImageData(band, 0, top);
    yield rowIndex / pixelHeight;
  }
}

/** Stroke a polyline of sim points. */
function polyline(ctx: Brush, pts: readonly (readonly number[])[], tx: Axis, ty: Axis) {
  ctx.beginPath();
  pts.forEach(([pointX, pointY], columnIndex) => (columnIndex ? ctx.lineTo(tx(pointX), ty(pointY)) : ctx.moveTo(tx(pointX), ty(pointY))));
}

function paintWater(ctx: Brush, map: GameMap, view: View, tx: Axis, ty: Axis) {
  const waterStyle = MAPVIEW.water;
  ctx.lineJoin = ctx.lineCap = 'round';
  for (const wt of map.water || []) {
    if (wt.kind === 'lake' && wt.poly) {
      polyline(ctx, wt.poly, tx, ty);
      ctx.closePath();
      ctx.fillStyle = waterStyle.lake;
      ctx.fill();
      ctx.strokeStyle = waterStyle.edge;
      ctx.lineWidth = 1;
      ctx.stroke();
    } else if ('pts' in wt && wt.pts) {
      polyline(ctx, wt.pts, tx, ty);
      ctx.strokeStyle = waterStyle.edge;
      ctx.lineWidth = Math.max(2, wt.half * 2 * view.k + 2);
      ctx.stroke();
      ctx.strokeStyle = waterStyle.river;
      ctx.lineWidth = Math.max(1.5, wt.half * 2 * view.k);
      ctx.stroke();
    }
  }
}

function paintRoads(ctx: Brush, map: GameMap, view: View, tx: Axis, ty: Axis) {
  ctx.lineJoin = ctx.lineCap = 'round';
  const order = ['dirt', 'rail', 'street', 'highway'];
  const roads = [...(map.roads || [])].sort((first, bridge) => order.indexOf(first.kind) - order.indexOf(bridge.kind));
  for (const rd of roads) {
    const [color, factor] = (MAPVIEW.road[rd.kind as keyof typeof MAPVIEW.road] || MAPVIEW.road.street) as [string, number];
    const width = Math.max(rd.kind === 'highway' ? 1.6 : 1, rd.half * 2 * view.k * factor);
    polyline(ctx, rd.pts, tx, ty);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
    if (rd.kind === 'rail' && width > 2) {
      ctx.setLineDash([1.2, Math.max(2, width * 0.9)]);
      ctx.strokeStyle = MAPVIEW.railTie;
      ctx.lineWidth = width * 1.6;
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  ctx.fillStyle = MAPVIEW.bridge;
  for (const bridge of map.bridges || []) {
    ctx.save();
    ctx.translate(tx(bridge.x), ty(bridge.y));
    ctx.rotate(bridge.rot || 0);
    const lengthPx = Math.max(2, bridge.len * view.k), Wd = Math.max(1.5, bridge.half * 2 * view.k);
    ctx.fillRect(-lengthPx / 2, -Wd / 2, lengthPx, Wd);
    ctx.restore();
  }
}

/** Fill one footprint path (circle or rotated box) at the current transform. */
function footprint(ctx: Brush, obstacle: Prop | Obstacle, scale: number, grow = 0) {
  ctx.beginPath();
  if (obstacle.hw === undefined) {
    ctx.arc(0, 0, Math.max(MAPVIEW.minPx / 2, (obstacle.r || 4) * scale + grow), 0, Math.PI * 2);
  } else {
    const hw = Math.max(MAPVIEW.minPx / 2, obstacle.hw * scale + grow), hh = Math.max(MAPVIEW.minPx / 2, obstacle.hh! * scale + grow);
    ctx.rect(-hw, -hh, hw * 2, hh * 2);
  }
}

/** Colour of an obstacle on the map: its kind's group, lighter for tall blocks; a tank that holds no fuel is a tall thing like others. */
function obstacleColor(obstacle: Obstacle) {
  const category = obstacle.kind === 'tank' && !obstacle.explosive ? 'tall' : GROUP_OF[obstacle.kind] || 'cover';
  return { color: MAPVIEW.colors[category as keyof typeof MAPVIEW.colors], lift: category === 'block' ? clamp((obstacle.height || 0) / 900, 0, 0.45) : 0 };
}

/** Run paint(o) for each thing with the origin at its centre, turned by its angle, shifted by lift(o) px (drop shadows). */
function* eachThing<Thing extends Prop | Obstacle>(ctx: Brush, view: View, list: Thing[], paint: (item: Thing) => void, lift?: (item: Thing) => number) {
  for (const [cellIndex, obstacle] of list.entries()) {
    if (cellIndex % MAPVIEW.slice.things === MAPVIEW.slice.things - 1) yield;
    const offset = lift ? lift(obstacle) : 0;
    ctx.save();
    ctx.translate(view.toX(obstacle.x) + offset * 0.7, view.toY(obstacle.y) + offset);
    ctx.rotate(obstacle.rot || 0);
    paint(obstacle);
    ctx.restore();
  }
}

const shadowLift = (obstacle: Obstacle) => Math.min(MAPVIEW.shadow.max, (obstacle.height || 0) * MAPVIEW.shadow.k);

/** Rubble, drop shadows and obstacles (lists in map order), without clearing first. */
function* paintThings(ctx: Brush, view: View, rubble: Prop[], obstacles: Obstacle[]) {
  const { k: scale } = view, fill = (obstacle: Prop | Obstacle) => { footprint(ctx, obstacle, scale); ctx.fill(); };
  ctx.fillStyle = MAPVIEW.rubble;
  yield* eachThing(ctx, view, rubble.filter((obstacle) => !obstacle.swept), fill);
  if (view.shadows) {
    ctx.fillStyle = MAPVIEW.shadow.color;
    yield* eachThing(ctx, view, obstacles.filter((obstacle) => GROUP_OF[obstacle.kind] !== 'tree'), fill, shadowLift);
  }
  yield* eachThing(ctx, view, obstacles, (obstacle) => {
    const { color, lift } = obstacleColor(obstacle);
    ctx.fillStyle = color;
    fill(obstacle);
    if (lift) { ctx.fillStyle = `rgba(${mapColors.blockHighlightRgb},${lift})`; ctx.fill(); }
    if (obstacle.explosive) {
      footprint(ctx, obstacle, scale, 0.8);
      ctx.strokeStyle = MAPVIEW.explosive;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  });
}

/** Pixels around a thing's centre that it (with its shadow and outline) may touch. */
const reachPx = (obstacle: Prop | Obstacle, scale: number) => Math.max(MAPVIEW.minPx, (obstacle.r ?? Math.hypot(obstacle.hw!, obstacle.hh!)) * scale) + MAPVIEW.shadow.max + 2;

/** Repaint the things around one fresh rubble heap: only its pixel box, so a collapse costs a fraction of a millisecond. */
function patchThings(ctx: Brush, map: GameMap, view: View, spot: Prop | Obstacle) {
  const cx = view.toX(spot.x), cy = view.toY(spot.y), radius = reachPx(spot, view.k);
  const x0 = Math.floor(cx - radius), y0 = Math.floor(cy - radius), patchWidth = Math.ceil(cx + radius) - x0, patchHeight = Math.ceil(cy + radius) - y0;
  const touches = (obstacle: Prop | Obstacle) => { const offset = radius + 1 + reachPx(obstacle, view.k); return Math.abs(view.toX(obstacle.x) - cx) < offset && Math.abs(view.toY(obstacle.y) - cy) < offset; };
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, y0, patchWidth, patchHeight);
  ctx.clip();
  ctx.clearRect(x0, y0, patchWidth, patchHeight);
  runNow(paintThings(ctx, view, map.rubble.filter(touches), map.obstacles.filter(touches)));
  ctx.restore();
}

/**
 * Step generator: the two layers for a map (yields progress 0..1). opts: pxPerUnit (device px per sim unit), margin (sim
 * units beyond the arena), shadows (drop shadows under obstacles; large views also get softened ground). Returns {base,
 * things, k, x0, y0, W, H, toX, toY, refresh()}; refresh() keeps `things` current after collapses, a few per call.
 */
export function* buildMapLayers(map: GameMap, { pxPerUnit, margin = 0, shadows = false }: { pxPerUnit: number; margin?: number; shadows?: boolean }) {
  const { w: arenaWidth, h: arenaHeight } = map.arena;
  const scale = pxPerUnit, x0 = -margin, y0 = -margin;
  const pixelWidth = Math.max(1, Math.ceil((arenaWidth + 2 * margin) * scale)), pixelHeight = Math.max(1, Math.ceil((arenaHeight + 2 * margin) * scale));
  const view = { k: scale, x0, y0, W: pixelWidth, H: pixelHeight, shadows, toX: (pointX: number) => (pointX - x0) * scale, toY: (pointY: number) => (pointY - y0) * scale };
  const base = makeCanvas(pixelWidth, pixelHeight), things = makeCanvas(pixelWidth, pixelHeight);
  const bctx = base.getContext('2d')!, tctx = things.getContext('2d')!;
  yield* part(paintGround(bctx, map, view, shadows && map.surface.cell * scale >= MAPVIEW.softFrom), 0, 0.9);
  yield;
  paintWater(bctx, map, view, view.toX, view.toY);
  paintRoads(bctx, map, view, view.toX, view.toY);
  yield 0.95;
  let heaps = map.rubble.length;
  yield* paintThings(tctx, view, map.rubble.slice(), map.obstacles.slice()); // copies: the world may run on between steps
  function refresh() {
    for (let patchCount = 0; patchCount < MAPVIEW.patchesPerFrame && heaps < map.rubble.length; patchCount++) patchThings(tctx, map, view, map.rubble[heaps++]);
  }
  return { base, things, k: scale, x0, y0, W: pixelWidth, H: pixelHeight, toX: view.toX, toY: view.toY, refresh };
}

/** Text with a dark halo at (x, y); the context's textAlign and textBaseline hold. */
export function haloText(ctx: Brush, text: string, pointX: number, pointY: number, font: string, color: string) {
  ctx.font = font;
  ctx.lineWidth = 3;
  ctx.strokeStyle = mapColors.labelHalo;
  ctx.strokeText(text, pointX, pointY);
  ctx.fillStyle = color;
  ctx.fillText(text, pointX, pointY);
}

/** The walls of a pass, or null: whose they are is told by the core that only the player's side has. {hostile, lines, gate, look}. */
export function wallsOf({ anchors }: GameMap) {
  if (!anchors?.lines) return null;
  const hostile = !anchors.core;
  return { hostile, ...(hostile ? BREACH : DEFENCE), look: MAPVIEW.lines[hostile ? 'hostile' : 'held'] };
}

/**
 * The walls of a pass: a bar over every gate and the wall's name east of the arena. index: the one fought over now (0: the first); shut(x, y): does that gate
 * of a broken wall still hold? */
export function drawLines(ctx: Brush, map: GameMap, toScreen: ToScreen, index: number = 0, shut: Test = () => false) {
  const { width, gap, font } = MAPVIEW.lines, { lines, gate, look } = wallsOf(map)!;
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  map.anchors.lines!.forEach(({ gates }, lineIndex) => {
    const color = lineIndex < index ? look.past : lineIndex === index ? look.now : look.next;
    gates.forEach(([pointX, pointY], gateIndex) => {
      const bar = lineIndex < index && shut(pointX, pointY) ? look.next : color, { half = gate.half, rot } = lines[lineIndex].gates[gateIndex] as { half?: number; rot?: number }, gatePoint = { x: pointX, y: pointY, rot };
      if (bar) paintSpan(ctx, bar, ...toScreen(...besideGate(gatePoint, -half)), ...toScreen(...besideGate(gatePoint, half)), width);
    });
    const [right, pointY] = toScreen(map.arena.w, gates[0][1]);
    haloText(ctx, lines[lineIndex].name, right + gap, pointY, font, color ?? (look as { pastName: string }).pastName);
  });
  ctx.restore();
}

/** How far north the player's side gets while a wall of the swarm's stands. */
export function drawFrontier(ctx: Brush, toScreen: ToScreen, pointY: number, arenaWidth: number) {
  const { color, dash, width } = MAPVIEW.frontier;
  ctx.beginPath();
  ctx.moveTo(...toScreen(0, pointY));
  ctx.lineTo(...toScreen(arenaWidth, pointY));
  ctx.setLineDash(dash);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.setLineDash([]);
}

/** The ground that a roof of the swarm's keeps strikes off, panel by panel ({from, to, x0, x1}, sim/roof.ts): hatched; look: of MAPVIEW, `falling` where it is coming down. */
export function drawRoof(ctx: Brush, toScreen: ToScreen, panels: readonly { from: number; to: number; x0: number; x1: number }[], arenaWidth: number, look: 'roof' | 'falling' = 'roof') {
  const { color, step, width } = MAPVIEW[look];
  ctx.beginPath();
  for (const { from, to, x0, x1 } of panels) {
    const left = Math.max(0, x0), right = Math.min(arenaWidth, x1), north = Math.max(0, to);
    for (let diagonal = Math.ceil((left - from) / step) * step; diagonal < right - north; diagonal += step) { // lines at 45 degrees, clipped to the ground they cover
      const startX = Math.max(left, diagonal + north), endX = Math.min(right, diagonal + from);
      ctx.moveTo(...toScreen(startX, startX - diagonal + strays(startX)));
      ctx.lineTo(...toScreen(endX, endX - diagonal + strays(endX)));
    }
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

/**
 * Bases whose guns and mines all face one side (the one the player starts on, as sim/director/bases.ts digs them in): that side as an
 * arc; from behind they are weak.
 */
export function drawBaseFronts(ctx: Brush, map: GameMap, toScreen: ToScreen, stands: Test = () => true) {
  const [px, py] = map.anchors.player;
  for (const [pointX, pointY, size] of map.anchors.bases) {
    const { r: radius, defences } = BASES.sizes[size as keyof typeof BASES.sizes];
    if (!('arc' in defences.mine) || !defences.mine.arc || !stands(pointX, pointY)) continue;
    const [sx, sy] = toScreen(pointX, pointY), [rim] = toScreen(pointX + radius, pointY);
    paintFront(ctx, MAPVIEW.bases[size as keyof typeof MAPVIEW.bases], sx, sy, rim - sx, angleTo(pointX, pointY, px, py), defences.mine.arc / 2);
  }
}

/** A pass before the battle: its walls and, where the player holds them, what stands behind them and the ways the swarm comes down. */
function drawPass(ctx: Brush, map: GameMap, toScreen: ToScreen, glyph: Glyph) {
  const { lines, core } = map.anchors, { structure, way } = MAPVIEW.anchors;
  drawLines(ctx, map, toScreen);
  if (!core) return;
  glyph(core, structure);
  for (const [pointX, pointY] of lines![0].heads) paintPointer(ctx, way, ...toScreen(pointX, pointY), Math.PI / 2);
}

/**
 * A map of the story before its night, with no more marks than the story has told of by then: of the bases only the one behind the swarm's walls, no place where a giant
 * comes, and no nests under closed ash (map.pall), where nobody knows them. A night played `again` has all its marks, but nobody sees through the ash then either.
 */
export function asTold(map: GameMap, again = false) {
  const { anchors: { bases, nests, bossSpawn, ...told }, pall } = map;
  if (again && !pall) return map;
  return { ...map, anchors: { ...told, bases: wallsOf(map)?.hostile ? bases.filter(([, , size]) => size === 'large') : [], ...(nests && !pall && { nests }) } };
}

/** A map as it is drawn before the drop: under closed ash without what the swarm has grown there, which would lead to its nests. */
export const fromAbove = (map: GameMap) => (map.pall ? { ...map, obstacles: map.obstacles.filter(({ kind }) => !MAPVIEW.grown.includes(kind)) } : map);

/** Mission anchors (start, objectives, swarm bases, nests, boss spawn) as small glyphs (MAPVIEW.anchors). */
export function drawAnchors(ctx: Brush, map: GameMap, toScreen: ToScreen) {
  const anchors = map.anchors, looks = MAPVIEW.anchors;
  const glyph = (pt: Anchor | undefined, look: Blip) => {
    const point = pt && toScreen(pt[0], pt[1]);
    if (point) paintBlip(ctx, look, point[0], point[1]);
  };
  const structures = anchors.structures ? Object.values(anchors.structures) : anchors.structure ? [anchors.structure] : []; // {name: [x, y]} or [[x, y]]
  /** A nest and the belt of mines around it. */
  const guarded = (pt: Anchor, look: Blip, ring: readonly number[] = GARRISON.mine.ring) => {
    const [pointX, pointY] = toScreen(pt[0], pt[1]), [rim] = toScreen(pt[0] + ring[1], pt[1]);
    paintReach(ctx, look, pointX, pointY, rim - pointX);
    glyph(pt, look);
  };
  for (const baseEntry of anchors.bases || []) guarded(
    baseEntry, MAPVIEW.bases[baseEntry[2] as keyof typeof MAPVIEW.bases],
    (BASES.sizes[baseEntry[2] as keyof typeof BASES.sizes].defences.mine as { ring?: number[] }).ring
  );
  if (anchors.bases?.length) drawBaseFronts(ctx, map, toScreen);
  for (const structure of structures) glyph(structure, looks.structure);
  for (const nest of anchors.nests || []) guarded(nest, looks.nest);
  if (anchors.lines) drawPass(ctx, map, toScreen, glyph);
  else glyph(anchors.bossSpawn, looks.boss);
  glyph(anchors.player, looks.player);
}

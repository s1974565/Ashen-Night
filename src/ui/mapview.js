// Top-down drawing of a map (docs/ARCHITECTURE.md "Map"), shared by the free-play / prep preview and the HUD radar.
// Two layers: `base` (hill-shaded ground, water, roads, bridges; never changes) and `things` (obstacles and rubble; patched
// where something collapsed). Anchors are drawn by the caller in screen space so text stays upright.
import { BREACH } from '../config/breach.js';
import { SURFACE } from '../config/catalog.js';
import { DEFENCE } from '../config/defence.js';
import { BASES, GARRISON } from '../config/swarm.js';
import { MAPVIEW } from '../config/ui.js';
import { besideGate } from '../core/gate.js';
import { angleTo, clamp, lerp } from '../core/math.js';
import { strays } from '../core/roof.js';
import { part, runNow } from '../core/tasks.js';
import { paintBlip, paintFront, paintPointer, paintReach, paintSpan } from './blips.js';

const SURFACE_RGB = Float64Array.from(SURFACE.flatMap((id) => MAPVIEW.surface[id] || MAPVIEW.surface.ash)); // r, g, b per surface id
const GROUP_OF = Object.fromEntries(Object.entries(MAPVIEW.groups).flatMap(([g, kinds]) => kinds.map((k) => [k, g])));

const makeCanvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

/** Bilinear lookup along one axis of a grid, for n points at(i): lower cell index and blend share (terrain sampleGrid's edges). */
function axis(n, at, origin, cell, count) {
  const cells = new Int32Array(n), shares = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const f = clamp((at(i) - origin) / cell, 0, count - 1.001);
    cells[i] = Math.floor(f);
    shares[i] = f - cells[i];
  }
  return { cells, shares };
}

/**
 * Surface colours blended between cells so their edges do not show; `soft` averages four samples half a cell apart, which
 * softens patch edges when a cell covers several pixels. Returns row(j, rgb), which fills W colour triples.
 */
function surfaceSampler(g, W, H, toWorldX, toWorldY, soft) {
  const taps = soft ? [-g.cell / 2, g.cell / 2] : [0], share = 1 / taps.length ** 2;
  const xs = taps.map((o) => axis(W, (i) => toWorldX(i) + o, g.x0, g.cell, g.cols));
  const ys = taps.map((o) => axis(H, (j) => toWorldY(j) + o, g.y0, g.cell, g.rows));
  return function row(j, rgb) {
    rgb.fill(0);
    for (const ay of ys) {
      const base = ay.cells[j] * g.cols, v = ay.shares[j], v1 = 1 - v;
      for (const { cells, shares } of xs) {
        for (let i = 0, o = 0; i < W; i++) {
          const n = base + cells[i], u = shares[i], w00 = (1 - u) * v1, w10 = u * v1, w01 = (1 - u) * v, w11 = u * v;
          const a = g.data[n] * 3, b = g.data[n + 1] * 3, e = g.data[n + g.cols] * 3, f = g.data[n + g.cols + 1] * 3;
          for (let k = 0; k < 3; k++, o++) {
            rgb[o] += (SURFACE_RGB[a + k] * w00 + SURFACE_RGB[b + k] * w10 + SURFACE_RGB[e + k] * w01 + SURFACE_RGB[f + k] * w11) * share;
          }
        }
      }
    }
  };
}

/** Ground heights at pixel centres; returns row(j, out), which fills W heights. dx, dy shift the samples (sim units). */
function heightSampler(g, W, H, toWorldX, toWorldY, dx, dy) {
  const ax = axis(W, (i) => toWorldX(i) + dx, g.x0, g.cell, g.cols), ay = axis(H, (j) => toWorldY(j) + dy, g.y0, g.cell, g.rows);
  return function row(j, out) {
    const base = ay.cells[j] * g.cols, v = ay.shares[j], d = g.data;
    for (let i = 0; i < W; i++) {
      const n = base + ax.cells[i], u = ax.shares[i];
      out[i] = lerp(lerp(d[n], d[n + 1], u), lerp(d[n + g.cols], d[n + g.cols + 1], u), v);
    }
  };
}

/** Hill-shaded ground, a few pixel rows per step. */
function* paintGround(ctx, map, view, soft) {
  const { k, x0, y0, W, H } = view, { w, h } = map.arena, hg = map.height;
  const wx = (i) => x0 + (i + 0.5) / k, wy = (j) => y0 + (j + 0.5) / k;
  const rowsAtOnce = MAPVIEW.slice.rows, band = ctx.createImageData(W, rowsAtOnce), px = band.data;
  const colours = surfaceSampler(map.surface, W, H, wx, wy, soft), rgb = new Float64Array(W * 3);
  const [here, east, south] = [[0, 0], [hg.cell, 0], [0, hg.cell]].map(
    ([dx, dy]) => ({ row: heightSampler(hg, W, H, wx, wy, dx, dy), z: new Float64Array(W) })
  );
  for (let j = 0; j < H; j++) {
    const top = j - (j % rowsAtOnce);
    colours(j, rgb);
    for (const s of [here, east, south]) s.row(j, s.z);
    const outsideY = wy(j) < 0 || wy(j) > h;
    for (let i = 0, o = (j - top) * W * 4; i < W; i++, o += 4) {
      const z = here.z[i], x = wx(i);
      let lit = clamp(1 - (east.z[i] - z + (south.z[i] - z)) * MAPVIEW.shade, 0.55, 1.45) * (1 + clamp(z, 0, 900) * MAPVIEW.heightTint);
      if (outsideY || x < 0 || x > w) lit *= MAPVIEW.outside;
      px[o] = rgb[i * 3] * lit; px[o + 1] = rgb[i * 3 + 1] * lit; px[o + 2] = rgb[i * 3 + 2] * lit; px[o + 3] = 255;
    }
    if (j - top < rowsAtOnce - 1 && j < H - 1) continue;
    ctx.putImageData(band, 0, top);
    yield j / H;
  }
}

/** Stroke a polyline of sim points. */
function polyline(ctx, pts, tx, ty) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(tx(x), ty(y)) : ctx.moveTo(tx(x), ty(y))));
}

function paintWater(ctx, map, view, tx, ty) {
  const W = MAPVIEW.water;
  ctx.lineJoin = ctx.lineCap = 'round';
  for (const wt of map.water || []) {
    if (wt.kind === 'lake' && wt.poly) {
      polyline(ctx, wt.poly, tx, ty);
      ctx.closePath();
      ctx.fillStyle = W.lake;
      ctx.fill();
      ctx.strokeStyle = W.edge;
      ctx.lineWidth = 1;
      ctx.stroke();
    } else if (wt.pts) {
      polyline(ctx, wt.pts, tx, ty);
      ctx.strokeStyle = W.edge;
      ctx.lineWidth = Math.max(2, wt.half * 2 * view.k + 2);
      ctx.stroke();
      ctx.strokeStyle = W.river;
      ctx.lineWidth = Math.max(1.5, wt.half * 2 * view.k);
      ctx.stroke();
    }
  }
}

function paintRoads(ctx, map, view, tx, ty) {
  ctx.lineJoin = ctx.lineCap = 'round';
  const order = ['dirt', 'rail', 'street', 'highway'];
  const roads = [...(map.roads || [])].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  for (const rd of roads) {
    const [color, f] = MAPVIEW.road[rd.kind] || MAPVIEW.road.street;
    const width = Math.max(rd.kind === 'highway' ? 1.6 : 1, rd.half * 2 * view.k * f);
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
  for (const b of map.bridges || []) {
    ctx.save();
    ctx.translate(tx(b.x), ty(b.y));
    ctx.rotate(b.rot || 0);
    const L = Math.max(2, b.len * view.k), Wd = Math.max(1.5, b.half * 2 * view.k);
    ctx.fillRect(-L / 2, -Wd / 2, L, Wd);
    ctx.restore();
  }
}

/** Fill one footprint path (circle or rotated box) at the current transform. */
function footprint(ctx, o, k, grow = 0) {
  ctx.beginPath();
  if (o.hw === undefined) {
    ctx.arc(0, 0, Math.max(MAPVIEW.minPx / 2, (o.r || 4) * k + grow), 0, Math.PI * 2);
  } else {
    const hw = Math.max(MAPVIEW.minPx / 2, o.hw * k + grow), hh = Math.max(MAPVIEW.minPx / 2, o.hh * k + grow);
    ctx.rect(-hw, -hh, hw * 2, hh * 2);
  }
}

/** Colour of an obstacle on the map: its kind's group, lighter for tall blocks; a tank that holds no fuel is a tall thing like others. */
function obstacleColor(o) {
  const g = o.kind === 'tank' && !o.explosive ? 'tall' : GROUP_OF[o.kind] || 'cover';
  return { color: MAPVIEW.colors[g], lift: g === 'block' ? clamp((o.height || 0) / 900, 0, 0.45) : 0 };
}

/** Run paint(o) for each thing with the origin at its centre, turned by its angle, shifted by lift(o) px (drop shadows). */
function* eachThing(ctx, view, list, paint, lift) {
  for (const [n, o] of list.entries()) {
    if (n % MAPVIEW.slice.things === MAPVIEW.slice.things - 1) yield;
    const d = lift ? lift(o) : 0;
    ctx.save();
    ctx.translate(view.toX(o.x) + d * 0.7, view.toY(o.y) + d);
    ctx.rotate(o.rot || 0);
    paint(o);
    ctx.restore();
  }
}

const shadowLift = (o) => Math.min(MAPVIEW.shadow.max, (o.height || 0) * MAPVIEW.shadow.k);

/** Rubble, drop shadows and obstacles (lists in map order), without clearing first. */
function* paintThings(ctx, view, rubble, obstacles) {
  const { k } = view, fill = (o) => { footprint(ctx, o, k); ctx.fill(); };
  ctx.fillStyle = MAPVIEW.rubble;
  yield* eachThing(ctx, view, rubble.filter((o) => !o.swept), fill);
  if (view.shadows) {
    ctx.fillStyle = MAPVIEW.shadow.color;
    yield* eachThing(ctx, view, obstacles.filter((o) => GROUP_OF[o.kind] !== 'tree'), fill, shadowLift);
  }
  yield* eachThing(ctx, view, obstacles, (o) => {
    const { color, lift } = obstacleColor(o);
    ctx.fillStyle = color;
    fill(o);
    if (lift) { ctx.fillStyle = `rgba(235,242,250,${lift})`; ctx.fill(); }
    if (o.explosive) {
      footprint(ctx, o, k, 0.8);
      ctx.strokeStyle = MAPVIEW.explosive;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  });
}

/** Pixels around a thing's centre that it (with its shadow and outline) may touch. */
const reachPx = (o, k) => Math.max(MAPVIEW.minPx, (o.r ?? Math.hypot(o.hw, o.hh)) * k) + MAPVIEW.shadow.max + 2;

/** Repaint the things around one fresh rubble heap: only its pixel box, so a collapse costs a fraction of a millisecond. */
function patchThings(ctx, map, view, spot) {
  const cx = view.toX(spot.x), cy = view.toY(spot.y), r = reachPx(spot, view.k);
  const x0 = Math.floor(cx - r), y0 = Math.floor(cy - r), w = Math.ceil(cx + r) - x0, h = Math.ceil(cy + r) - y0;
  const touches = (o) => { const d = r + 1 + reachPx(o, view.k); return Math.abs(view.toX(o.x) - cx) < d && Math.abs(view.toY(o.y) - cy) < d; };
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, y0, w, h);
  ctx.clip();
  ctx.clearRect(x0, y0, w, h);
  runNow(paintThings(ctx, view, map.rubble.filter(touches), map.obstacles.filter(touches)));
  ctx.restore();
}

/**
 * Step generator: the two layers for a map (yields progress 0..1). opts: pxPerUnit (device px per sim unit), margin (sim
 * units beyond the arena), shadows (drop shadows under obstacles; large views also get softened ground). Returns {base,
 * things, k, x0, y0, W, H, toX, toY, refresh()}; refresh() keeps `things` current after collapses, a few per call.
 */
export function* buildMapLayers(map, { pxPerUnit, margin = 0, shadows = false }) {
  const { w, h } = map.arena;
  const k = pxPerUnit, x0 = -margin, y0 = -margin;
  const W = Math.max(1, Math.ceil((w + 2 * margin) * k)), H = Math.max(1, Math.ceil((h + 2 * margin) * k));
  const view = { k, x0, y0, W, H, shadows, toX: (x) => (x - x0) * k, toY: (y) => (y - y0) * k };
  const base = makeCanvas(W, H), things = makeCanvas(W, H);
  const bctx = base.getContext('2d'), tctx = things.getContext('2d');
  yield* part(paintGround(bctx, map, view, shadows && map.surface.cell * k >= MAPVIEW.softFrom), 0, 0.9);
  yield;
  paintWater(bctx, map, view, view.toX, view.toY);
  paintRoads(bctx, map, view, view.toX, view.toY);
  yield 0.95;
  let heaps = map.rubble.length;
  yield* paintThings(tctx, view, map.rubble.slice(), map.obstacles.slice()); // copies: the world may run on between steps
  function refresh() {
    for (let n = 0; n < MAPVIEW.patchesPerFrame && heaps < map.rubble.length; n++) patchThings(tctx, map, view, map.rubble[heaps++]);
  }
  return { base, things, k, x0, y0, W, H, toX: view.toX, toY: view.toY, refresh };
}

/** Text with a dark halo at (x, y); the context's textAlign and textBaseline hold. */
export function haloText(ctx, text, x, y, font, color) {
  ctx.font = font;
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(4,7,10,0.85)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

/** The walls of a pass, or null: whose they are is told by the core that only the player's side has. {hostile, lines, gate, look}. */
export function wallsOf({ anchors }) {
  if (!anchors?.lines) return null;
  const hostile = !anchors.core;
  return { hostile, ...(hostile ? BREACH : DEFENCE), look: MAPVIEW.lines[hostile ? 'hostile' : 'held'] };
}

/**
 * The walls of a pass: a bar over every gate and the wall's name east of the arena. index: the one fought over now (0: the first); shut(x, y): does that gate
 * of a broken wall still hold? */
export function drawLines(ctx, map, toScreen, index = 0, shut = () => false) {
  const { width, gap, font } = MAPVIEW.lines, { lines, gate, look } = wallsOf(map);
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  map.anchors.lines.forEach(({ gates }, i) => {
    const color = i < index ? look.past : i === index ? look.now : look.next;
    gates.forEach(([x, y], k) => {
      const bar = i < index && shut(x, y) ? look.next : color, { half = gate.half, rot } = lines[i].gates[k], g = { x, y, rot };
      if (bar) paintSpan(ctx, bar, ...toScreen(...besideGate(g, -half)), ...toScreen(...besideGate(g, half)), width);
    });
    const [right, y] = toScreen(map.arena.w, gates[0][1]);
    haloText(ctx, lines[i].name, right + gap, y, font, color ?? look.pastName);
  });
  ctx.restore();
}

/** How far north the player's side gets while a wall of the swarm's stands. */
export function drawFrontier(ctx, toScreen, y, w) {
  const { color, dash, width } = MAPVIEW.frontier;
  ctx.beginPath();
  ctx.moveTo(...toScreen(0, y));
  ctx.lineTo(...toScreen(w, y));
  ctx.setLineDash(dash);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.setLineDash([]);
}

/** The ground that a roof of the swarm's keeps strikes off, panel by panel ({from, to, x0, x1}, sim/roof.js): hatched; look: of MAPVIEW, `falling` where it is coming down. */
export function drawRoof(ctx, toScreen, panels, w, look = 'roof') {
  const { color, step, width } = MAPVIEW[look];
  ctx.beginPath();
  for (const { from, to, x0, x1 } of panels) {
    const left = Math.max(0, x0), right = Math.min(w, x1), north = Math.max(0, to);
    for (let u = Math.ceil((left - from) / step) * step; u < right - north; u += step) { // lines at 45 degrees, clipped to the ground they cover
      const a = Math.max(left, u + north), b = Math.min(right, u + from);
      ctx.moveTo(...toScreen(a, a - u + strays(a)));
      ctx.lineTo(...toScreen(b, b - u + strays(b)));
    }
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

/**
 * Bases whose guns and mines all face one side (the one the player starts on, as sim/director/bases.js digs them in): that side as an
 * arc; from behind they are weak.
 */
export function drawBaseFronts(ctx, map, toScreen, stands = () => true) {
  const [px, py] = map.anchors.player;
  for (const [x, y, size] of map.anchors.bases) {
    const { r, defences } = BASES.sizes[size];
    if (!defences.mine.arc || !stands(x, y)) continue;
    const [sx, sy] = toScreen(x, y), [rim] = toScreen(x + r, y);
    paintFront(ctx, MAPVIEW.bases[size], sx, sy, rim - sx, angleTo(x, y, px, py), defences.mine.arc / 2);
  }
}

/** A pass before the battle: its walls and, where the player holds them, what stands behind them and the ways the swarm comes down. */
function drawPass(ctx, map, toScreen, glyph) {
  const { lines, core } = map.anchors, { structure, way } = MAPVIEW.anchors;
  drawLines(ctx, map, toScreen);
  if (!core) return;
  glyph(core, structure);
  for (const [x, y] of lines[0].heads) paintPointer(ctx, way, ...toScreen(x, y), Math.PI / 2);
}

/**
 * A map of the story before its night, with no more marks than the story has told of by then: of the bases only the one behind the swarm's walls, no place where a giant
 * comes, and no nests under closed ash (map.pall), where nobody knows them. A night played `again` has all its marks, but nobody sees through the ash then either.
 */
export function asTold(map, again = false) {
  const { anchors: { bases, nests, bossSpawn, ...told }, pall } = map;
  if (again && !pall) return map;
  return { ...map, anchors: { ...told, bases: wallsOf(map)?.hostile ? bases.filter(([, , size]) => size === 'large') : [], ...(nests && !pall && { nests }) } };
}

/** A map as it is drawn before the drop: under closed ash without what the swarm has grown there, which would lead to its nests. */
export const fromAbove = (map) => (map.pall ? { ...map, obstacles: map.obstacles.filter(({ kind }) => !MAPVIEW.grown.includes(kind)) } : map);

/** Mission anchors (start, objectives, swarm bases, nests, boss spawn) as small glyphs (MAPVIEW.anchors). */
export function drawAnchors(ctx, map, toScreen) {
  const A = map.anchors || {}, looks = MAPVIEW.anchors;
  const glyph = (pt, look) => {
    const p = pt && toScreen(pt[0], pt[1]);
    if (p) paintBlip(ctx, look, p[0], p[1]);
  };
  const structures = A.structures ? Object.values(A.structures) : A.structure ? [A.structure] : []; // {name: [x, y]} or [[x, y]]
  /** A nest and the belt of mines around it. */
  const guarded = (pt, look, ring = GARRISON.mine.ring) => {
    const [x, y] = toScreen(pt[0], pt[1]), [rim] = toScreen(pt[0] + ring[1], pt[1]);
    paintReach(ctx, look, x, y, rim - x);
    glyph(pt, look);
  };
  for (const b of A.bases || []) guarded(b, MAPVIEW.bases[b[2]], BASES.sizes[b[2]].defences.mine.ring);
  if (A.bases?.length) drawBaseFronts(ctx, map, toScreen);
  for (const s of structures) glyph(s, looks.structure);
  for (const n of A.nests || []) guarded(n, looks.nest);
  if (A.lines) drawPass(ctx, map, toScreen, glyph);
  else glyph(A.bossSpawn, looks.boss);
  glyph(A.player, looks.player);
}

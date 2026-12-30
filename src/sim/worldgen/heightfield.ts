import type { Context, Scenery } from './types.ts';
// Ground height: per-biome relief (warped fbm hills, badlands terraces), mountains framing the arena with passes where roads
// and rivers leave, slag heaps, settlement pads, the slope clamp inside the arena and building pads under footprints.
import { SLICE } from '../../config/game.ts';
import { CAPITAL } from '../../config/world/capital.ts';
import { RELIEF, WORLDGEN, PAD, PAD_KINDS } from '../../config/world/worldgen.ts';
import { clamp, lerp, smoothstep } from '../../core/math.ts';
import { plateauAt } from '../../core/world/plateau.ts';
import { warped, ridged, fbm } from '../../core/noise.ts';
import { eachCellSteps, everyCell, round1, stampObject } from './grid.ts';
import { sampleGrid } from '../terrain.ts';
import { baseGround, outside, perArea, perEdge, viewShare } from './context.ts';
import { pitAt } from './pitwalls.ts';
import { valleyAt } from './valley.ts';

/** Soft terrace: steps of `step` with transitions of share `sharp` around each half step. */
function terrace(value: number, step: number, sharp: number) {
  const progress = value / step, factor = Math.floor(progress);
  return (factor + smoothstep(0.5 - sharp, 0.5 + sharp, progress - factor)) * step;
}

/** Remaining mountain share near passes (1 far away, RELIEF.passFloor on a pass axis). */
function passFactor(context: Context, positionX: number, positionY: number) {
  let slot = 1;
  for (const pass of context.passes) {
    let progress = (positionX - pass.x) * pass.dx + (positionY - pass.y) * pass.dy;
    progress = progress < 0 ? 0 : progress > RELIEF.passReach ? RELIEF.passReach : progress;
    const ex = positionX - pass.x - pass.dx * progress, ey = positionY - pass.y - pass.dy * progress, distance = Math.sqrt(ex * ex + ey * ey), width = pass.half ?? RELIEF.passWidth;
    if (distance < width * 2.2) slot = Math.min(slot, lerp(RELIEF.passFloor, 1, smoothstep(width * 0.5, width * 2.2, distance)));
  }
  return slot;
}

/** Relief inside and around the arena (hills, terraces). */
function reliefAt(context: Context, positionX: number, positionY: number) {
  const relief = context.relief, scale = relief.scale;
  let height = relief.amp * (2 * warped(positionX / scale, positionY / scale, context.seed, relief.warp / scale, RELIEF.octaves) - 1);
  if (relief.terrace) height = terrace(height + relief.amp, relief.terrace, RELIEF.terraceSharp) - relief.amp;
  for (const list of [context.hills, context.mounds]) {
    for (const hl of list) {
      const d2 = ((positionX - hl.x) ** 2 + (positionY - hl.y) ** 2) / (hl.r * hl.r);
      if (d2 < 9) height += hl.h * Math.exp(-d2 * 1.6);
    }
  }
  for (const circle of context.craters) {
    const ex = positionX - circle.x, ey = positionY - circle.y, rr = circle.r * 1.5;
    if (ex > rr || ex < -rr || ey > rr || ey < -rr) continue;
    const distance = Math.sqrt(ex * ex + ey * ey) / circle.r;
    if (distance < 1) height -= circle.depth * (1 - distance * distance);
    else if (distance < 1.5) height += circle.depth * RELIEF.crater.rim * (1 - Math.abs(distance - 1.2) / 0.3) * (distance < 1.2 ? (distance - 1) / 0.2 : 1);
  }
  return height;
}

/** Mountain height at an outside distance od (0 inside the arena). */
function mountainAt(context: Context, positionX: number, positionY: number, od: number) {
  const relief = context.relief;
  if (od <= relief.start) return 0;
  const progress = (od - relief.start) / relief.rise;
  const ramp = smoothstep(0, 1, progress) * (1 - RELIEF.foothill) + RELIEF.foothill * smoothstep(0, 0.25, progress);
  const ms = relief.mscale, base = lerp(relief.mountain[0], relief.mountain[1], fbm(positionX / ms, positionY / ms, context.seed + 31, 3));
  const crest = ridged(positionX / (ms * 0.42), positionY / (ms * 0.42), context.seed + 47, RELIEF.mountainOctaves);
  let height = base * ((1 - relief.ridge) + relief.ridge * crest) * ramp;
  if (relief.mesa) height = terrace(height, relief.mesa, RELIEF.mesaSharp);
  return height * passFactor(context, positionX, positionY) * viewShare(context, positionX, positionY, CAPITAL.gap.land);
}

/** Slag/spoil heaps (industrial) as gaussian mounds placed outside the arena. */
function heapsAt(context: Context, positionX: number, positionY: number) {
  let height = 0;
  for (const hp of context.heaps) {
    const d2 = ((positionX - hp.x) ** 2 + (positionY - hp.y) ** 2) / (hp.r * hp.r);
    if (d2 < 4) height += hp.h * Math.max(0, 1 - d2 * 0.25) ** 2;
  }
  return height;
}

/** Plan the extra relief features (inside hills, shell craters, heaps outside) before the base pass. */
export function planRelief(context: Context) {
  const relief = context.relief, rng = context.rng, CRATER = RELIEF.crater, [px, py] = context.anchors.player;
  for (const [fx, fy, radius, height] of context.recipe.special?.slag || []) context.mounds.push({ x: fx * context.w, y: fy * context.h, r: radius, h: height });
  for (let slot = 0, step = 0, count = perArea(context, relief.craters || 0); slot < count && step < count * 12; step++) {
    const radius = rng.range(...CRATER.r), positionX = rng.range(radius + 80, context.w - radius - 80), positionY = rng.range(radius + 80, context.h - radius - 80);
    if (Math.hypot(positionX - px, positionY - py) < CRATER.clear + radius || context.sites.some((settlement) => Math.hypot(positionX - settlement.x, positionY - settlement.y) < settlement.r * 0.7 + radius)
      || baseGround(context.anchors).some((end) => Math.hypot(positionX - end.x, positionY - end.y) < end.r + radius)) continue;
    if (context.craters.some((circle) => Math.hypot(circle.x - positionX, circle.y - positionY) < circle.r + radius + 40)) continue;
    context.craters.push({ x: positionX, y: positionY, r: radius, depth: radius * CRATER.depth });
    slot++;
  }
  if (relief.amp >= RELIEF.hill.minAmp && !relief.terrace) {
    const HILL = RELIEF.hill;
    for (let slot = 0, count = perArea(context, rng.int(...HILL.count)); slot < count; slot++) {
      context.hills.push({ x: rng.range(0.15, 0.85) * context.w, y: rng.range(0.15, 0.85) * context.h, r: rng.range(...HILL.r), h: rng.range(...HILL.h) });
    }
  }
  for (let slot = 0; slot < perEdge(context, relief.heaps || 0); slot++) {
    const side = rng.int(0, 3), progress = rng.range(0.1, 0.9), off = rng.range(...RELIEF.heapOffset);
    const positionX = side === 0 ? -off : side === 1 ? context.w + off : progress * context.w, positionY = side === 2 ? -off : side === 3 ? context.h + off : progress * context.h;
    context.heaps.push({ x: positionX, y: positionY, r: rng.range(...RELIEF.heapRadius), h: rng.range(...RELIEF.heapHeight) });
  }
}

/** Fill ctx.height with relief + mountains + heaps, or the pit, the valley or the plateau there is instead of the mountains. */
export function* baseHeights(context: Context) {
  const heights = context.height, { pit } = context.recipe.special ?? {}, { plateau } = context;
  yield* everyCell(context.grid, (index, positionX, positionY) => {
    const od = outside(context, positionX, positionY);
    if (pit) {
      heights[index] = reliefAt(context, positionX, positionY) * (1 - smoothstep(0, 200, od)) + pitAt(context, positionX, positionY, od, od > 0 ? passFactor(context, positionX, positionY) : 1);
      return;
    }
    if (context.valley) {
      heights[index] = reliefAt(context, positionX, positionY) + valleyAt(context, index, positionX, positionY);
      return;
    }
    if (plateau) {
      heights[index] = reliefAt(context, positionX, positionY) + plateauAt(plateau, positionX, positionY);
      return;
    }
    heights[index] = reliefAt(context, positionX, positionY) + mountainAt(context, positionX, positionY, od) + (od > 0 ? heapsAt(context, positionX, positionY) : 0);
  });
}

/** Height at (x, y) from the working grid. */
export const hAt = (context: Context, positionX: number, positionY: number) => sampleGrid(context.hgrid, positionX, positionY);

/** Pull the ground of settlements and bases toward its mean height (skips water cells; the water carve runs again afterwards). */
export function* flattenSites(context: Context) {
  const layout = context.grid, heights = context.height, rock = context.valley?.def.mesa ? context.valley.d : null; // nobody levels the rock of the canyon
  const bases = baseGround(context.anchors).map((end) => ({ ...end, blend: 1, level: 1 }));
  for (const { pads } of [...context.sites, context, { pads: bases }]) {
    for (const pad of pads) {
      let sum = 0, count = 0;
      yield* eachCellSteps(layout, pad.x - pad.r, pad.y - pad.r, pad.x + pad.r, pad.y + pad.r, (index, positionX, positionY) => {
        if (!context.wclass[index] && !((rock?.[index] ?? 0) > 0) && (positionX - pad.x) ** 2 + (positionY - pad.y) ** 2 < pad.r * pad.r) { sum += heights[index]; count++; }
      });
      if (!count) continue;
      const target = sum / count, reach = pad.r + RELIEF.padSkirt, blend = pad.blend ?? RELIEF.padBlend;
      yield* eachCellSteps(layout, pad.x - reach, pad.y - reach, pad.x + reach, pad.y + reach, (index, positionX, positionY) => {
        if (context.wclass[index] > 1 || (rock?.[index] ?? 0) > 0) return;
        const distance = Math.hypot(positionX - pad.x, positionY - pad.y);
        heights[index] = lerp(heights[index], target, blend * (1 - smoothstep(pad.r * (pad.level ?? RELIEF.padLevel), reach, distance)));
      });
    }
  }
}

/**
 * Limit slopes inside the arena to WORLDGEN.maxSlope by lowering (two chamfer passes of h = min(h, h_n + s*d)).
 * Locked cells (bridge decks) are kept.
 */
export function* clampSlopes(context: Context) {
  const layout = context.grid, heights = context.height, locks = context.lock, cols = layout.cols, maxRise = WORLDGEN.maxSlope * layout.cell, sd = maxRise * Math.SQRT2;
  const c0 = Math.max(1, Math.floor((-layout.x0) / layout.cell) - 2), c1 = Math.min(cols - 2, Math.ceil((context.w - layout.x0) / layout.cell) + 2);
  const r0 = Math.max(1, Math.floor((-layout.y0) / layout.cell) - 2), r1 = Math.min(layout.rows - 2, Math.ceil((context.h - layout.y0) / layout.cell) + 2);
  for (let pass = 0; pass < 2; pass++) {
    for (let row = r0; row <= r1; row++) {
      for (let column = c0; column <= c1; column++) {
        const index = row * cols + column;
        if (locks[index]) continue;
        let offsetY = heights[index];
        offsetY = Math.min(offsetY, heights[index - 1] + maxRise, heights[index - cols] + maxRise, heights[index - cols - 1] + sd, heights[index - cols + 1] + sd);
        heights[index] = offsetY;
      }
      if (row % SLICE.rows === 0) yield;
    }
    for (let radius = r1; radius >= r0; radius--) {
      for (let column = c1; column >= c0; column--) {
        const index = radius * cols + column;
        if (locks[index]) continue;
        heights[index] = Math.min(heights[index], heights[index + 1] + maxRise, heights[index + cols] + maxRise, heights[index + cols + 1] + sd, heights[index + cols - 1] + sd);
      }
      if (radius % SLICE.rows === 0) yield;
    }
  }
}

/** Flatten a pad under every building-like obstacle (PAD_KINDS), blending back over a skirt sized to the height change. */
export function* flattenPads(context: Context) {
  const layout = context.grid, heights = context.height;
  for (const scenery of context.obstacles) {
    if (!PAD_KINDS.includes(scenery.kind) || scenery.fixedPad) continue;
    yield;
    let sum = 0, count = 0, lo = Infinity, hi = -Infinity;
    stampObject(
      layout, scenery, PAD.border,
      (index) => { if (!context.lock[index]) { sum += heights[index]; count++; lo = Math.min(lo, heights[index]); hi = Math.max(hi, heights[index]); } }
    );
    if (!count) continue;
    const target = sum / count, skirt = Math.max(PAD.skirt, (1.5 * Math.max(hi - target, target - lo)) / PAD.skirtSlope);
    stampObject(layout, scenery, PAD.border + skirt, (index, sd) => {
      if (context.lock[index] || context.wclass[index] > 1) return;
      heights[index] = lerp(target, heights[index], smoothstep(PAD.border, PAD.border + skirt, sd));
    });
  }
}

/** Set o.base: the lowest ground under the footprint (so nothing floats), or the level it was built to (`level`). */
export function setBase(context: Context, scenery: Scenery) {
  if (scenery.level !== undefined) { scenery.base = scenery.level; return; }
  let lo = hAt(context, scenery.x, scenery.y);
  if (scenery.shape === 'circle') {
    for (let slot = 0; slot < 4; slot++) lo = Math.min(lo, hAt(context, scenery.x + Math.cos(slot * 1.571) * scenery.r * 0.8, scenery.y + Math.sin(slot * 1.571) * scenery.r * 0.8));
  } else {
    const cosine = Math.cos(scenery.rot), sine = Math.sin(scenery.rot);
    for (const [offsetX, offsetY] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      lo = Math.min(lo, hAt(context, scenery.x + cosine * offsetX * scenery.hw - sine * offsetY * scenery.hh, scenery.y + sine * offsetX * scenery.hw + cosine * offsetY * scenery.hh));
    }
  }
  scenery.base = clamp(round1(lo), -1e4, 1e4);
}

export function* setBases(context: Context) {
  for (const [count, scenery] of context.obstacles.entries()) {
    if (count % SLICE.obstacles === 0) yield;
    if (!scenery.baseSet) setBase(context, scenery);
  }
}

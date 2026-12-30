// What only the valley of the dam has (valley.js; recipe.special.valley with a `dam`): the floor that climbs a step at every line of doors, the river as wide as its doors, the hills from which one
// gets onto the bridges over them, and the sheer rock nobody gets over, beside the doors and along the field's border.
import { SURFACE_ID } from '../../config/catalog.js';
import { DEFENCE } from '../../config/defence.js';
import { VALLEY as V } from '../../config/valley.js';
import { chaikin } from '../../core/curve.js';
import { alongGate, behindGate, besideGate, hillRise } from '../../core/gate.js';
import { taperDist } from '../../core/geom.js';
import { clamp, lerp, smoothstep } from '../../core/math.js';
import { fbm } from '../../core/noise.js';
import { makeDeck } from '../terrain.js';
import { eachCellSteps } from './grid.js';

const { over: OVER, hill: HILL, ramp: RAMP } = DEFENCE.barrage;

/** All doors, each with its line, counted from 0. */
export const doorsOf = ({ recipe: { special: { stronghold } } }) => stronghold.lines.flatMap(({ gates }, line) => gates.map((g) => ({ ...g, line })));

/** Height of the floor at (x, y): a step up behind every line of doors, by the nearest door of each. d: how far it is into the rock, where the step is a slope. */
export function floorAt({ valley: { gates, def } }, x, y, d = 0) {
  let h = 0;
  for (let line = 0; ; line++) {
    let door = null;
    for (const g of gates) if (g.line === line && (!door || Math.abs(g.x - x) < Math.abs(door.x - x))) door = g;
    if (!door) return h;
    h += def.step * smoothstep(-20 - d * 2, d * 2, behindGate(door, x, y));
  }
}

/** The river as reaches, each level in itself: they meet at the doors, whose points in its course carry which it is. */
export function layRiver(ctx, course) {
  const { river: R } = V, { lines } = ctx.recipe.special.stronghold, reaches = [[]];
  for (const p of course) {
    if (Array.isArray(p)) { reaches.at(-1).push(p); continue; }
    const g = lines[p.door[0]].gates[p.door[1]];
    reaches.at(-1).push([...besideGate(g, 0, -R.straight), g.half], [...besideGate(g, 0), g.half]);
    reaches.push([[...besideGate(g, 0), g.half], [...besideGate(g, 0, R.straight), g.half]]);
  }
  reaches.forEach((pts, i) => {
    const lined = resampled(chaikin(pts, 3), R.step), [x, y] = lined[lined.length >> 1];
    ctx.rivers.push({ kind: 'river', half: Math.min(...lined.map((p) => p[2])), pts: lined, level: floorAt(ctx, x, y) - R.drop, depth: R.depth, frozen: false, ford: true, ends: [i > 0, i < reaches.length - 1], wild: R.wild });
  });
}

/** A line with a point every `step` units or so, with all that its points carry. */
function resampled(pts, step) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let k = 1; k <= n; k++) out.push(a.map((v, c) => lerp(v, b[c], k / n)));
  }
  return out;
}

/** The hills beside the doors, over whose tops one gets onto the bridges: they stand as they are, whatever the river and the slopes around them do. */
export function* raiseHills(ctx) {
  if (!ctx.valley?.def.dam) return;
  const { gates, def: { step } } = ctx.valley, { reach, wide, uneven: [rough, scale] } = V.hills;
  for (const g of gates) {
    const top = step * (g.line + 1) + OVER;
    yield* eachCellSteps(ctx.grid, g.x - reach, g.y - reach, g.x + reach, g.y + reach, (i, x, y) => {
      const u = Math.abs(alongGate(g, x, y)) - g.half, v = behindGate(g, x, y);
      if (u < 0 || u > HILL.wide * wide || v < 0 || v > HILL.crest + HILL.back) return;
      const rise = clamp(hillRise(HILL, v), 0, 1);
      const uneven = (fbm(x / scale, y / scale, ctx.seed + 231, 2) - 0.5) * rough * Math.min(1, 4 * rise * (1 - rise)), floor = floorAt(ctx, x, y);
      ctx.height[i] = Math.max(ctx.height[i], lerp(Math.min(floor, ctx.height[i]), top, rise) + uneven);
      ctx.lock[i] = 1;
    });
    (ctx.decks ??= []).push(makeDeck(g, top));
  }
}

/** fn(i, v, height) for the cells under the ramps up the hills and up to `margin` beside them: how far behind the door, and how high the ramp runs there. */
function* underRamps({ grid, valley: { gates, def: { step } } }, margin, fn) {
  const { reach } = V.hills, from = RAMP.from - margin, to = RAMP.from + RAMP.wide + RAMP.kerb + RAMP.stair + margin;
  for (const g of gates) yield* eachCellSteps(grid, g.x - reach, g.y - reach, g.x + reach, g.y + reach, (i, x, y) => {
    const u = Math.abs(alongGate(g, x, y)) - g.half, v = behindGate(g, x, y);
    if (u >= from && u <= to && v >= HILL.crest) fn(i, v, step * (g.line + 1) + OVER * hillRise(HILL, v));
  });
}

/** Would something of radius r at (x, y) stand on a ramp or before its foot? */
export const onRamp = ({ valley: { gates } }, x, y, r) => gates.some((g) => {
  const u = Math.abs(alongGate(g, x, y)) - g.half, v = behindGate(g, x, y);
  return u > RAMP.from - r && u < RAMP.from + RAMP.wide + RAMP.kerb + RAMP.stair + r && v > HILL.crest - r && v < HILL.crest + HILL.back + RAMP.wide * 2 + r;
});

/** The ground under the ramps, as even as they are; down to the bed of the river where that comes up to their foot. After the river has dug its bed. */
export function* layRamps(ctx) {
  if (!ctx.valley?.def.dam) return;
  yield* underRamps(ctx, ctx.grid.cell, (i, v, height) => {
    if (v > HILL.crest + HILL.back && ctx.height[i] >= height) return;
    ctx.height[i] = height;
    ctx.lock[i] = 1;
  });
}

/** Concrete under them, as far as they are dry: nothing grows there, and steps sound like it. */
export function* paintRamps(ctx) {
  if (!ctx.valley?.def.dam) return;
  const dry = HILL.crest + HILL.back * (1 + V.river.drop / OVER);
  yield* underRamps(ctx, 0, (i, v, height) => { if (v < dry && ctx.height[i] <= height + 0.5) ctx.surface[i] = SURFACE_ID.concrete; });
}

/** Where the sheer walls run that join the doors of each line with each other and with the border: pieces [from, to]. */
export function curtainsOf({ w }, gates) {
  const { beside, front } = V.curtain, out = [], end = (g, side) => besideGate(g, side * (g.half + beside), -front);
  for (let line = 0; ; line++) {
    const row = gates.filter((g) => g.line === line).sort((a, b) => a.x - b.x);
    if (!row.length) return out;
    const run = [[-V.block.margin, end(row[0], -1)[1]], ...row.flatMap((g) => [end(g, -1), end(g, 1)]), [w + V.block.margin, end(row.at(-1), 1)[1]]];
    for (let i = 0; i < run.length; i += 2) out.push([run[i], run[i + 1]]);
  }
}

/** (x, y) moved by as much as a curtain wanders there, or back (`by` -1); at the doors it stands where it is told to. */
export function strayed({ seed, valley: { gates } }, x, y, by = 1) {
  const [amount, scale] = V.curtain.wander, calm = smoothstep(...V.curtain.calm, Math.min(...gates.map((g) => Math.hypot(x - g.x, y - g.y))));
  return [x, y + by * calm * amount * (fbm(x / scale, 0.5, seed + 233, 2) - 0.5) * 2];
}

/** The rock that nobody gets over, on top of the slopes: beside the doors and along the field's border, but where the valley is open. */
export function sheerAt(ctx, x, y, d) {
  const C = V.curtain, R = V.rim, [px, py] = strayed(ctx, x, y);
  let off = Infinity;
  for (const [a, b] of ctx.valley.curtains) off = Math.min(off, taperDist(px, py, [...a, 0], [...b, 0]));
  const curtain = off < C.half[1] ? (1 - smoothstep(...C.half, off)) * (0.85 + 0.3 * fbm(x / 60, y / 60, ctx.seed + 235, 2)) : 0;
  const border = Math.min(x, ctx.w - x, y) + (fbm(x / R.wander[1], y / R.wander[1], ctx.seed + 237, 2) - 0.5) * 2 * R.wander[0];
  return curtain * C.rise + (1 - smoothstep(R.at[1], R.at[0], border)) * R.rise * smoothstep(...R.into, d);
}

import type { Context, Door } from './types.ts';
import type { GameMap } from '../terrain.ts';
// What only the valley of the dam has (valley.ts; recipe.special.valley with a `dam`): the floor that climbs a step at every line of doors, the river as wide as its doors, the hills from which one
// gets onto the bridges over them, and the ridges beside the doors and along the field's border.
import { SURFACE_ID } from '../../config/world/catalog.ts';
import { DEFENCE } from '../../config/missions/defence.ts';
import { VALLEY } from '../../config/missions/valley.ts';
import { chaikin } from '../../core/curve.ts';
import { alongGate, behindGate, besideGate, hillRise } from '../../core/world/gate.ts';
import { taperDist } from '../../core/geom.ts';
import { clamp, lerp, smoothstep } from '../../core/math.ts';
import { crests, fbm } from '../../core/noise.ts';
import { makeDeck } from '../terrain.ts';
import { eachCellSteps } from './grid.ts';

const { over: OVER, hill: HILL, ramp: RAMP } = DEFENCE.barrage;

/** All doors, each with its line, counted from 0. */
export const doorsOf = (context: Context) => (context.recipe.special!.stronghold as typeof DEFENCE).lines.flatMap(({ gates }, line) => gates.map((gun) => ({ ...gun, line })));

/** Height of the floor at (x, y): a step up behind every line of doors, by the nearest door of each. d: how far it is into the rock, where the step is a slope. */
export function floorAt(context: Context, positionX: number, positionY: number, distance: number = 0) {
  const { gates, def } = context.valley!;
  let height = 0;
  for (let line = 0; ; line++) {
    let door = null;
    for (const otherDoor of gates) if (otherDoor.line === line && (!door || Math.abs(otherDoor.x - positionX) < Math.abs(door.x - positionX))) door = otherDoor;
    if (!door) return height;
    height += def.step! * smoothstep(-20 - distance * 2, distance * 2, behindGate(door, positionX, positionY));
  }
}

/** The river as reaches, each level in itself: they meet at the doors, whose points in its course carry which it is. */
export function layRiver(context: Context, course: (number[] | {door: number[]})[]) {
  const { river: RIVER } = VALLEY, { lines } = context.recipe.special!.stronghold as typeof DEFENCE, reaches: number[][][] = [[]];
  for (const point of course) {
    if (Array.isArray(point)) { reaches.at(-1)!.push(point); continue; }
    const gun = lines[point.door[0]].gates[point.door[1]];
    reaches.at(-1)!.push([...besideGate(gun, 0, -RIVER.straight), gun.half], [...besideGate(gun, 0), gun.half]);
    reaches.push([[...besideGate(gun, 0), gun.half], [...besideGate(gun, 0, RIVER.straight), gun.half]]);
  }
  reaches.forEach((pts, index) => {
    const lined = resampled(chaikin(pts, 3), RIVER.step), [positionX, positionY] = lined[lined.length >> 1];
    context.rivers.push({
      kind: 'river', half: Math.min(...lined.map((point) => point[2])), pts: lined,
      level: floorAt(context, positionX, positionY) - RIVER.drop, depth: RIVER.depth, frozen: false, ford: true,
      ends: [index > 0, index < reaches.length - 1], wild: RIVER.wild
    });
  });
}

/** A line with a point every `step` units or so, with all that its points carry. */
function resampled(pts: number[][], step: number) {
  const out = [pts[0]];
  for (let index = 1; index < pts.length; index++) {
    const values = pts[index - 1], otherValues = pts[index], count = Math.max(1, Math.round(Math.hypot(otherValues[0] - values[0], otherValues[1] - values[1]) / step));
    for (let slot = 1; slot <= count; slot++) out.push(values.map((offsetY, currentIndex) => lerp(offsetY, otherValues[currentIndex], slot / count)));
  }
  return out;
}

/** The valley floor ends behind the dam, but the grid runs well into the lake. Keep its bed open to the distant water. */
function* highland(context: Context, lake: NonNullable<GameMap['reservoir']>) {
  const { grid, height, seed, w, h } = context, { beyond, scale, rise, bank, wander, depth, shore, peaks } = VALLEY.highland;
  const { level, line } = lake;
  yield* eachCellSteps(grid, grid.x0, 0, Infinity, Infinity, (index, x, y) => {
    const edge = smoothstep(...beyond, Math.max(-x, x - w, y - h)) * smoothstep(0, scale, y);
    if (!edge) return;
    const upland = height[index] + edge * rise * crests(x / scale, y / scale, seed + 247);
    const behind = smoothstep(...beyond, y - h);
    height[index] = upland;
    if (behind) {
      let off = Infinity;
      for (let i = 1; i < line.length; i++) off = Math.min(off, taperDist(x, y, line[i - 1], line[i]));
      off += wander[0] * (2 * fbm(x / wander[1], y / wander[1], seed + 251) - 1);
      const bed = level - depth + (depth + shore) * smoothstep(...bank, off);
      height[index] = lerp(upland, bed, behind * (1 - smoothstep(...peaks, off)));
    }
  });
}

/** The hills beside the doors, over whose tops one gets onto the bridges: they stand as they are, whatever the river and the slopes around them do. */
export function* raiseHills(context: Context) {
  if (!context.valley?.def.dam) return;
  const { lake } = context.valley.def;
  if (lake) yield* highland(context, lake);
  const { gates, def: { step } } = context.valley, { reach, wide, uneven: [rough, scale] } = VALLEY.hills;
  for (const door of gates) {
    const top = step! * (door.line + 1) + OVER;
    yield* eachCellSteps(context.grid, door.x - reach, door.y - reach, door.x + reach, door.y + reach, (index, positionX, positionY) => {
      const offsetX = Math.abs(alongGate(door, positionX, positionY)) - door.half, offsetY = behindGate(door, positionX, positionY);
      if (offsetX < 0 || offsetX > HILL.wide * wide || offsetY < 0 || offsetY > HILL.crest + HILL.back) return;
      const rise = clamp(hillRise(HILL, offsetY), 0, 1);
      const uneven = (fbm(positionX / scale, positionY / scale, context.seed + 231, 2) - 0.5) * rough * Math.min(1, 4 * rise * (1 - rise)), floor = floorAt(context, positionX, positionY);
      context.height[index] = Math.max(context.height[index], lerp(Math.min(floor, context.height[index]), top, rise) + uneven);
      context.lock[index] = 1;
    });
    (context.decks ??= []).push(makeDeck(door, top));
  }
}

/** fn(i, v, height) for the cells under the ramps up the hills and up to `margin` beside them: how far behind the door, and how high the ramp runs there. */
function* underRamps({ grid, valley }: Context, margin: number, fn: (index: number, behind: number, height: number) => void) {
  const { gates, def: { step } } = valley!;
  const { reach } = VALLEY.hills, from = RAMP.from - margin, to = RAMP.from + RAMP.wide + RAMP.kerb + RAMP.stair + margin;
  for (const door of gates) yield* eachCellSteps(grid, door.x - reach, door.y - reach, door.x + reach, door.y + reach, (index, positionX, positionY) => {
    const offsetX = Math.abs(alongGate(door, positionX, positionY)) - door.half, offsetY = behindGate(door, positionX, positionY);
    if (offsetX >= from && offsetX <= to && offsetY >= HILL.crest) fn(index, offsetY, step! * (door.line + 1) + OVER * hillRise(HILL, offsetY));
  });
}

/** Keep the firing platforms and the foot of each approach clear of rocks. */
export const onRamp = (context: Context, positionX: number, positionY: number, radius: number) => context.valley!.gates.some((door) => {
  const offsetX = Math.abs(alongGate(door, positionX, positionY)) - door.half, offsetY = behindGate(door, positionX, positionY);
  if (offsetX > -radius && offsetX < HILL.wide + radius && offsetY > -DEFENCE.barrage.wing.front - radius && offsetY < HILL.crest + radius) return true;
  return offsetX > RAMP.from - radius && offsetX < RAMP.from + RAMP.wide + RAMP.kerb + RAMP.stair + radius && offsetY > HILL.crest - radius && offsetY < HILL.crest + HILL.back + RAMP.wide * 2 + radius;
});

/** The ground under the ramps, as even as they are; down to the bed of the river where that comes up to their foot. After the river has dug its bed. */
export function* layRamps(context: Context) {
  if (!context.valley?.def.dam) return;
  yield* underRamps(context, context.grid.cell, (index, offsetY, height) => {
    if (offsetY > HILL.crest + HILL.back && context.height[index] >= height) return;
    context.height[index] = height;
    context.lock[index] = 1;
  });
}

/** Concrete under them, as far as they are dry: nothing grows there, and steps sound like it. */
export function* paintRamps(context: Context) {
  if (!context.valley?.def.dam) return;
  const dry = HILL.crest + HILL.back * (1 + VALLEY.river.drop / OVER);
  yield* underRamps(context, 0, (index, offsetY, height) => { if (offsetY < dry && context.height[index] <= height + 0.5) context.surface[index] = SURFACE_ID.concrete; });
}

/** Where the sheer walls run that join the doors of each line with each other and with the border: pieces [from, to]. */
export function curtainsOf({ w: width }: Context, gates: Door[]) {
  const { beside, front } = VALLEY.curtain, out = [], end = (door: Door, side: number) => besideGate(door, side * (door.half + beside), -front);
  for (let line = 0; ; line++) {
    const row = gates.filter((door) => door.line === line).sort((door, currentDoor) => door.x - currentDoor.x);
    if (!row.length) return out;
    const run = [[-VALLEY.block.margin, end(row[0], -1)[1]], ...row.flatMap((door) => [end(door, -1), end(door, 1)]), [width + VALLEY.block.margin, end(row.at(-1)!, 1)[1]]];
    for (let index = 0; index < run.length; index += 2) out.push([run[index], run[index + 1]]);
  }
}

/** (x, y) moved by as much as a curtain wanders there, or back (`by` -1); at the doors it stands where it is told to. */
export function strayed({ seed, valley }: Context, positionX: number, positionY: number, by: number = 1) {
  const [amount, scale] = VALLEY.curtain.wander, calm = smoothstep(...VALLEY.curtain.calm, Math.min(...valley!.gates.map((door) => Math.hypot(positionX - door.x, positionY - door.y))));
  return [positionX, positionY + by * calm * amount * (fbm(positionX / scale, 0.5, seed + 233, 2) - 0.5) * 2];
}

/** Rock ridges beside the flood doors and along the edges of the valley. */
export function sheerAt(context: Context, positionX: number, positionY: number, distance: number) {
  const CURTAIN = VALLEY.curtain, RIM = VALLEY.rim, [px, py] = strayed(context, positionX, positionY);
  let off = Infinity;
  for (const [values, otherValues] of context.valley!.curtains) off = Math.min(off, taperDist(px, py, [...values, 0], [...otherValues, 0]));
  const curtain = off < CURTAIN.half[1] ? (1 - smoothstep(...CURTAIN.half, off)) * (0.85 + 0.3 * fbm(positionX / 60, positionY / 60, context.seed + 235, 2)) : 0;
  const border = Math.min(positionX, context.w - positionX, positionY) + (fbm(positionX / RIM.wander[1], positionY / RIM.wander[1], context.seed + 237, 2) - 0.5) * 2 * RIM.wander[0];
  return curtain * CURTAIN.rise + (1 - smoothstep(RIM.at[1], RIM.at[0], border)) * RIM.rise * smoothstep(...RIM.into, distance);
}

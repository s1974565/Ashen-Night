import * as swatch from '../../theme/materials.ts';
import type { GameEvent } from '../../sim/types.ts';
import type { Obstacle } from '../../sim/terrain.ts';
import type { Builder } from './builder.ts';
import type { Slots } from './slots.ts';
import type { PropRecord } from './place.ts';
// A wall that shows where it was hurt (obstacle.scars, sim/terrain/destruction.ts): each third of it is a body with its own slot and four parts with one each, which come off as it wears (event
// plateFalls): one half of its armour, the brow, the other half, and at last a piece out of its crest. Behind them are torn steel, black concrete and bare iron, there from the start and hidden
// until then, so nothing is built while the battle runs. What still stands chars and cracks with the harm of its own third.
import { VISUALS } from '../../config/index.ts';
import { clamp, lerp } from '../../core/math.ts';
import { MODE, SETTLED } from './patterns.ts';
import { DEEP, PLATE, WORN, outline, run } from './wallprofile.ts';
import { pick, range } from './parts.ts';

export interface Third { body: number; parts: number[]; off: number; foot: [number, number, number] | null; top: [number, number, number] | null; shown?: number }
interface Cladding { grow?: number; up?: number; tint?: number; lamps?: () => void }

const PARTS = 4, OUT = 11, LEAN = 0.385, IRON = swatch.umber634, wallScars = VISUALS.wallScars;

/** Slots that the walls among `list` need besides their own. */
export const scarSlots = (list: Obstacle[]) => list.reduce((count, offset) => count + (offset.scars?.length ?? 0) * (PARTS + 1), 0);

/** The slots of a wall's thirds: [{body, parts, off (how many have come off), foot, top ([x, y, z] where it stands and where it smokes)}]. What has come off before the scene was made is gone. */
export function scarsOf(slots: Slots, obstacle: Obstacle, base: number, height: number) {
  const alloc = () => slots.alloc(obstacle.x, base, obstacle.y, height);
  return obstacle.off!.map<Third>((off) => {
    const body = alloc(), parts = Array.from({ length: PARTS }, alloc);
    for (const slot of parts.slice(0, off)) slots.collapse(slot, MODE.crumble, 0, 0, SETTLED, 0);
    return { body, parts, off, foot: null, top: null };
  });
}

/** What the plates hide at x, w wide: iron up and across the slope of the body, burnt patches on it. face(y): how far out the body is at that height; the plates lie closer to it the higher up. */
function innards(builder: Builder, posX: number, width: number, height: number, face: (value: number) => number) {
  const under = (across: number) => face(height * across) - lerp(3, -0.4, across / 0.58);
  for (const along of [-0.4, -0.15, 0.12, 0.38]) builder.beam(
    'rust', posX + along * width, 2, under(0.01), posX + (along + range(builder, -0.05, 0.05)) * width,
    height * 0.58, under(0.58), 3, { cast: false, tint: IRON }
  );
  for (const across of [0.16, 0.33, 0.49]) builder.beam(
    'rust', posX - width * 0.47, height * (across + range(builder, -0.03, 0.03)), under(across) + 0.4,
    posX + width * 0.47, height * (across + range(builder, -0.03, 0.03)), under(across) + 0.4, 2.4,
    { cast: false, tint: IRON }
  );
  for (let index = 0; index < 3; index++) {
    const across = range(builder, 0.14, 0.4), scale = width * range(builder, 0.25, 0.42);
    builder.box('charred', posX + range(builder, -0.25, 0.25) * width, height * across - scale / 2, face(height * across) - 0.2, scale, scale, 1, { rx: LEAN, cast: false });
  }
}

/** The core of the wall under its crest from y0 to y1, w wide with its face at z: black concrete, broken casts in it, and bars that stick out of them. */
function bite(builder: Builder, posX: number, width: number, y0: number, y1: number, posZ: number) {
  builder.box('panel', posX, y0, posZ + 1, width, y1 - y0, 2, { tint: swatch.stone464 });
  for (let index = 0; index < 7; index++) {
    const size = range(builder, 9, 19);
    builder.box(
      'panel', posX + ((index + 0.5) / 7 - 0.5) * width * 0.92, y1 - size - range(builder, 0, 20), posZ + 2,
      size * 1.4, size, 11,
      { rx: range(builder, -0.25, 0.25), rz: range(builder, -0.4, 0.4), tint: pick(builder, WORN), cast: false }
    );
  }
  for (let index = 0; index < 7; index++) {
    const along = posX + range(builder, -0.44, 0.44) * width, posY = range(builder, y1 - 30, y1 - 8);
    builder.beam('rust', along, y0 + range(builder, 2, 12), posZ - 0.6, along + range(builder, -7, 7), posY, posZ - range(builder, 1, 6), 1.8, { cast: false, tint: IRON });
  }
}

/**
 * One third at x, w wide, in its slots, `OUT` before the ground that the wall holds up. grow, up: of a rib (outline), whose armour is in one plate; lamps: draws what goes with its brow.
 */
export const clad = (
  builder: Builder, third: Third, posX: number, width: number, thickness: number, height: number, foot: number,
  options?: Cladding
) => builder.sub(0, 0, -OUT, 0, () => cladThird(builder, third, posX, width, thickness, height, foot, options));

function cladThird(builder: Builder, third: Third, posX: number, width: number, thickness: number, height: number, foot: number, { grow = 0, up = 0, tint, lamps }: Cladding = {}) {
  const { body, parts } = third, { body: core, brow, glacis, sill } = outline(thickness, height, foot, grow, up), top = height + up, edge = sill - 3, face = (posY: number) => -thickness - foot + ((foot - 12) * (posY + 16)) / (edge + 16);
  const wide = width + (grow ? -3 : 0.5), low = height * 0.58, posZ = -thickness - 13;
  builder.as(body, () => {
    run(builder, 'metalDark', core, posX, wide, { tint: DEEP });
    innards(builder, posX, width, height, face);
    bite(builder, posX, wide, low, top - 7, posZ);
  });
  builder.as(parts[3], () => builder.box('metalDark', posX, low - 4, posZ - 3, wide, top - 42 - low, 3, { tint: DEEP }));
  const plate = (part: number, at: number, wideOf: number) => builder.as(part, () => run(builder, 'armour', glacis, at, wideOf, { tint: tint ?? pick(builder, PLATE) }));
  if (grow) plate(parts[2], posX, width);
  else for (const side of [-1, 1]) plate(parts[1 + side], posX + (side * width) / 4, width / 2 - 2);
  builder.as(parts[1], () => {
    run(builder, 'armour', brow, posX, width + (grow ? 4 : -2), { tint: pick(builder, PLATE) });
    if (lamps) return lamps();
    builder.box('coolGlow', posX, sill + 4, posZ - 6, width - 10, 1.8, 3, { glow: 1.2, cast: false });
    builder.box('warmGlow', posX, sill - 3, posZ - 5.4, width * 0.34, 4.5, 2, { glow: 1.4, cast: false });
  });
  stand(builder, third, posX, thickness, height, foot);
}

const stand = (builder: Builder, third: Third, posX: number, thickness: number, height: number, foot: number) => Object.assign(
  third,
  { foot: builder.toWorld(posX, -4, -thickness - foot), top: builder.toWorld(posX, height * wallScars.smoke, -thickness - 14) }
);

/** The double door of steel between the ribs of a gate, `gate` half its width: ledges on either leaf, the beam over them, and the upper part of the leaves. */
export function cladGate(builder: Builder, third: Third, gate: number, thickness: number, height: number, foot: number) {
  const { body, parts } = third, step = height * 0.58;
  builder.as(body, () => {
    for (const side of [-1, 1]) {
      builder.box('metal', (side * gate) / 2, -12, -14, gate - 1.5, step + 12, 30, { tint: PLATE[2] });
      builder.box('charred', side * gate * 0.5, height * range(builder, 0.1, 0.3), -29.4, gate * 0.6, height * 0.24, 1, { cast: false });
    }
    bite(builder, 0, 2 * gate - 4, step - 4, height - 24, -28);
  });
  builder.as(parts[3], () => { for (const side of [-1, 1]) builder.box('metal', (side * gate) / 2, step, -16, gate - 1.5, height - 22 - step, 32, { tint: PLATE[2] }); });
  for (const side of [-1, 1]) {
    builder.as(parts[1 + side], () => {
      builder.box('metal', (side * gate) / 2, -10, -31, gate - 6, height * 0.8, 4, { tint: PLATE[1] });
      for (const posY of [0.12, 0.36, 0.6]) builder.box('metalDark', (side * gate) / 2, height * posY, -35, gate - 8, 14, 6, { tint: DEEP, cast: false });
      for (const along of [-0.3, 0.3]) builder.box('metalDark', (side * gate) / 2 + along * gate, 0, -36, 7, height - 34, 5, { tint: DEEP, cast: false });
      builder.box('allyGlow', side * 5, 26, -39, 2, height * 0.5, 1, { cast: false });
    });
  }
  builder.as(parts[1], () => {
    run(builder, 'metal', outline(thickness, height, foot, 2).brow, 0, 2 * gate + 4, { tint: PLATE[0] });
    builder.box('hazard', 0, height - 34, -thickness - 27, 2 * gate, 7, 2, { cast: false });
    builder.box('coolGlow', 0, height - 40, -thickness - 18, 2 * gate - 12, 2, 2, { glow: 1.1, cast: false });
  });
  stand(builder, third, 0, thickness, height, foot);
}

/** Runs fn(slot) for all that is left of a record: its own slot and, on such a wall, that of every part still on it. */
export function eachSlot({ slot, thirds }: PropRecord, fn: (slot: number) => void) {
  fn(slot);
  for (const { body, parts, off } of thirds ?? []) for (const slotId of [body, ...parts.slice(off)]) fn(slotId);
}

/** Chars and cracks each third by its own harm. */
export function showScars({ o: object, thirds }: PropRecord, slots: Slots, time: number) {
  thirds!.forEach((third, index) => {
    const depth = clamp(object.scars![index] * wallScars.char, 0, 1), was = third.shown ?? 0;
    if (depth - was < wallScars.step) return;
    third.shown = depth;
    for (const slot of [third.body, ...third.parts.slice(third.off)]) {
      slots.setDamage(slot, depth);
      slots.hit(slot, time, Math.min(1, (depth - was) * wallScars.flash));
    }
  });
}

/** A part comes off (event plateFalls): armour tips over outward and lies at the foot for a while, what was higher up comes down in pieces. */
export function shed({ thirds, down }: PropRecord, slots: Slots, { third, part, aim }: Extract<GameEvent, { type: 'plateFalls' }>, time: number) {
  const progress = thirds?.[third];
  if (!progress || down || part < progress.off) return;
  const slot = progress.parts[part], { tip, crumble } = wallScars;
  progress.off = part + 1;
  if (part % 2) return slots.collapse(slot, MODE.crumble, time, aim, crumble.dur, crumble.tilt);
  slots.pivot(slot, ...progress.foot!);
  slots.collapse(slot, MODE.topple, time, aim, tip.dur, 0, tip.lies);
}

/** Where it smokes: from its worst third. */
export function wound({ o: object, thirds }: PropRecord) {
  const [posX, posY, posZ] = thirds![object.scars!.indexOf(Math.max(...object.scars!))].top!;
  return { x: posX, y: posY, z: posZ };
}

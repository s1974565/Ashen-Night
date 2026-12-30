import type { Context } from './types.ts';
// Landmarks: single things worth walking to in the open country, each telling something in passing. A wayside chapel, a radio
// mast, a gun battery, a freight depot, an orchard, a row of wind turbines, a lone drill rig, a field of burned-out machines.
import { LANDMARKS } from '../../config/world/worldgen.ts';
import { MASK } from './context.ts';
import { pave } from './surface.ts';
import { OFF_ROAD, place, addDecor, strew } from './place.ts';
import { frame, lineOf, addCar, xy } from './settlements/common.ts';

/** A small church with its yard: a fence with a gate, old trees, a bench. */
export function chapel(context: Context, positionX: number, positionY: number, rot: number) {
  const rng = context.rng, at = frame(positionX, positionY, rot), group = context.groupSeq++;
  pave(context, positionX, positionY, rot, 60, 130, 0, 'gravel');
  if (!place(context, 'church', { x: positionX, y: positionY, rot, hw: 48, hh: 84, style: rng.pick(['stone', 'wood']) }, OFF_ROAD)) return;
  for (const su of [-1, 1]) {
    lineOf(context, 'fence', ...at(su * 190, -190), ...at(su * 190, 190), { style: 'wood', group, gaps: [{ t: 0.5, w: 140 }], place: OFF_ROAD });
    for (const offsetY of [-110, 110]) place(context, 'tree', { ...xy(at(su * 125, offsetY)), style: rng.pick(context.biome.nature.trees) }, OFF_ROAD);
    addDecor(context, 'bench', ...at(su * 40, -120), rot);
    addDecor(context, 'lamp', ...at(su * 60, -150), rot);
  }
  strew(context, ['flowers', 'grass', 'stump'], 9, positionX, positionY, 160, 160);
}

/** A tall radio mast with its hut behind a fence. */
export function mast(context: Context, positionX: number, positionY: number, rot: number) {
  const at = frame(positionX, positionY, rot), group = context.groupSeq++;
  pave(context, positionX, positionY, rot, 140, 120, 0, 'gravel', MASK.PAVED);
  if (!place(context, 'tower', { x: positionX, y: positionY }, OFF_ROAD)) return;
  place(context, 'container', { ...xy(at(0, 116)), rot, style: 'white' }, OFF_ROAD);
  for (const [ax, ay, bx, by, gate] of [[-190, -190, 190, -190, true], [190, -190, 190, 190], [190, 190, -190, 190], [-190, 190, -190, -190, true]] as const) {
    lineOf(context, 'fence', ...at(ax, ay), ...at(bx, by), { style: 'chain', group, gaps: gate ? [{ t: 0.5, w: 150 }] : [], place: OFF_ROAD });
  }
  for (const offsetX of [-150, 150]) addDecor(context, 'lamp', ...at(offsetX, -150), rot);
  strew(context, ['barrel', 'debris'], 4, positionX, positionY, 130, 130);
}

/** An abandoned gun battery: two bunkers behind sandbags, a watchtower, the trucks that were to take the crews away. */
export function battery(context: Context, positionX: number, positionY: number, rot: number) {
  const rng = context.rng, at = frame(positionX, positionY, rot);
  pave(context, positionX, positionY, rot, 230, 130, 0, 'dirt', MASK.PAVED);
  for (const su of [-1, 1]) {
    place(context, 'bunker', { ...xy(at(su * 130, -60)), rot, style: rng.pick(['concrete', 'sandbag']) }, OFF_ROAD);
    lineOf(context, 'sandbag', ...at(su * 60, -180), ...at(su * 220, -180), { seg: 60, place: OFF_ROAD });
    place(context, 'truck', { ...xy(at(su * 170, 120)), rot: rot + rng.range(-0.5, 0.5), style: 'military' }, OFF_ROAD);
  }
  place(context, 'watchtower', { ...xy(at(0, 90)), rot }, OFF_ROAD);
  const group = context.groupSeq++;
  for (let slot = 0; slot < 4; slot++) place(context, 'crate', { ...xy(at(-40 + (slot % 2) * 36, -30 + (slot >> 1) * 36)), rot, hw: 17, hh: 17, group }, OFF_ROAD);
  strew(context, ['barrel', 'debris', 'skeleton', 'cone'], 9, positionX, positionY, 240, 160);
}

/** A freight depot: rows of stacked containers under a crane, a truck still waiting for its load. */
export function depot(context: Context, positionX: number, positionY: number, rot: number) {
  const rng = context.rng, at = frame(positionX, positionY, rot), styles = ['blue', 'white', 'rust', 'green'];
  pave(context, positionX, positionY, rot, 260, 180, 0, 'concrete', MASK.PAVED);
  place(context, 'crane', { ...xy(at(-10, 0)), rot }, OFF_ROAD);
  for (const offsetY of [-130, 130]) {
    const group = context.groupSeq++;
    for (let offsetX = -200; offsetX <= 200; offsetX += 100) {
      if (!rng.chance(0.75)) continue;
      place(context, 'container', { ...xy(at(offsetX, offsetY)), rot, style: rng.pick(styles), group, height: rng.chance(0.4) ? 100 : undefined }, OFF_ROAD);
    }
  }
  place(context, 'truck', { ...xy(at(170, 0)), rot: rot + rng.range(-0.3, 0.3), style: 'cargo' }, OFF_ROAD);
  addCar(context, ...at(-190, 10), rot + 0.4, { style: 'pickup', place: OFF_ROAD });
  for (const offsetX of [-240, 240]) addDecor(context, 'lamp', ...at(offsetX, 60), rot);
  strew(context, ['barrel', 'cone', 'tire', 'debris'], 8, positionX, positionY, 240, 100);
}

/** Fruit trees in rows with a store shed at the end. */
export function orchard(context: Context, positionX: number, positionY: number, rot: number) {
  const rng = context.rng, at = frame(positionX, positionY, rot), ORCHARD = LANDMARKS.orchard;
  for (let row = 0; row < ORCHARD.rows; row++) {
    for (let column = 0; column < ORCHARD.trees; column++) {
      if (rng.chance(ORCHARD.missing)) continue;
      place(context, 'tree', {
        ...xy(at((column - (ORCHARD.trees - 1) / 2) * ORCHARD.step, (row - (ORCHARD.rows - 1) / 2) * ORCHARD.step)), r: 11, height: rng.range(...ORCHARD.height), style: 'broad',
      }, OFF_ROAD);
    }
  }
  const end = (ORCHARD.trees / 2) * ORCHARD.step + 70;
  place(context, 'barn', { ...xy(at(end, 0)), rot: rot + Math.PI / 2, hw: 72, hh: 46, style: 'red' }, OFF_ROAD);
  strew(context, ['haybale', 'log', 'barrel'], 5, ...at(end, 0), 130, 130);
}

/** A row of wind turbines, seen from far away. */
export function turbines(context: Context, positionX: number, positionY: number, rot: number) {
  const TURBINES = LANDMARKS.turbines, at = frame(positionX, positionY, rot), count = context.rng.int(...TURBINES.count);
  for (let slot = 0; slot < count; slot++) {
    const [tx, ty] = at((slot - (count - 1) / 2) * TURBINES.step, 0);
    if (!place(context, 'turbine', { x: tx, y: ty }, OFF_ROAD)) continue;
    pave(context, tx, ty, 0, 0, 0, 50, 'gravel');
    addDecor(context, 'barrel', tx + 40, ty + 20, 0);
  }
  place(context, 'container', { ...xy(at(0, 110)), rot, style: 'white' }, OFF_ROAD);
}

/** A drill rig left at work: a conveyor to an ore tank, spoil boulders, an ore truck. */
export function drill(context: Context, positionX: number, positionY: number, rot: number) {
  const rng = context.rng, at = frame(positionX, positionY, rot), group = context.groupSeq++;
  pave(context, positionX, positionY, 0, 0, 0, 210, 'gravel', MASK.PAVED);
  if (!place(context, 'rig', { x: positionX, y: positionY, rot, hw: 50, hh: 40, group }, OFF_ROAD)) return;
  place(context, 'conveyor', { ...xy(at(110, 0)), rot, hw: 62, hh: 13, group }, OFF_ROAD);
  place(context, 'silo', { ...xy(at(204, 0)), r: 32, style: 'cement', group }, OFF_ROAD);
  place(context, 'truck', { ...xy(at(60, 130)), rot: rot + rng.range(-0.4, 0.4), style: 'cargo' }, OFF_ROAD);
  for (let slot = 0; slot < 3; slot++) place(context, 'boulder', { ...xy(at(-140 + rng.range(-20, 20), (slot - 1) * 130)), r: rng.range(38, 54) }, OFF_ROAD);
  strew(context, ['rubble', 'barrel', 'tire', 'debris'], 9, positionX, positionY, 180, 180);
}

/** Where a column was caught in the open: burned-out machines all pointing the same way. */
export function wreckfield(context: Context, positionX: number, positionY: number, rot: number) {
  const rng = context.rng, at = frame(positionX, positionY, rot), count = rng.int(...LANDMARKS.wreckfield.count);
  for (let slot = 0; slot < count; slot++) {
    const [wx, wy] = at((Math.floor(slot / 2) - (count / 2 - 1) / 2) * 170 + rng.range(-30, 30), (slot % 2 ? 1 : -1) * rng.range(60, 110));
    const wreck = { x: wx, y: wy, rot: rot + rng.range(-0.5, 0.5), hw: rng.range(44, 74), hh: rng.range(20, 32), height: rng.range(30, 60) };
    if (!place(context, 'wreck', wreck, OFF_ROAD)) continue;
    pave(context, wx, wy, 0, 0, 0, rng.range(70, 100), 'ash');
    strew(context, ['debris', 'tire', 'rubble', 'skeleton'], 3, wx, wy, 90, 70);
  }
}

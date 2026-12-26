// Landmarks: single things worth walking to in the open country, each telling something in passing. A wayside chapel, a radio
// mast, a gun battery, a freight depot, an orchard, a row of wind turbines, a lone drill rig, a field of burned-out machines.
import { LANDMARKS } from '../../config/worldgen.js';
import { M } from './context.js';
import { pave } from './surface.js';
import { OFF_ROAD, place, addDecor, strew } from './place.js';
import { frame, lineOf, addCar, xy } from './settlements/common.js';

/** A small church with its yard: a fence with a gate, old trees, a bench. */
export function chapel(ctx, x, y, rot) {
  const rng = ctx.rng, at = frame(x, y, rot), group = ctx.groupSeq++;
  pave(ctx, x, y, rot, 60, 130, 0, 'gravel');
  if (!place(ctx, 'church', { x, y, rot, hw: 48, hh: 84, style: rng.pick(['stone', 'wood']) }, OFF_ROAD)) return;
  for (const su of [-1, 1]) {
    lineOf(ctx, 'fence', ...at(su * 190, -190), ...at(su * 190, 190), { style: 'wood', group, gaps: [{ t: 0.5, w: 140 }], place: OFF_ROAD });
    for (const v of [-110, 110]) place(ctx, 'tree', { ...xy(at(su * 125, v)), style: rng.pick(ctx.biome.nature.trees) }, OFF_ROAD);
    addDecor(ctx, 'bench', ...at(su * 40, -120), rot);
    addDecor(ctx, 'lamp', ...at(su * 60, -150), rot);
  }
  strew(ctx, ['flowers', 'grass', 'stump'], 9, x, y, 160, 160);
}

/** A tall radio mast with its hut behind a fence. */
export function mast(ctx, x, y, rot) {
  const at = frame(x, y, rot), group = ctx.groupSeq++;
  pave(ctx, x, y, rot, 140, 120, 0, 'gravel', M.PAVED);
  if (!place(ctx, 'tower', { x, y }, OFF_ROAD)) return;
  place(ctx, 'container', { ...xy(at(0, 116)), rot, style: 'white' }, OFF_ROAD);
  for (const [ax, ay, bx, by, gate] of [[-190, -190, 190, -190, true], [190, -190, 190, 190], [190, 190, -190, 190], [-190, 190, -190, -190, true]]) {
    lineOf(ctx, 'fence', ...at(ax, ay), ...at(bx, by), { style: 'chain', group, gaps: gate ? [{ t: 0.5, w: 150 }] : [], place: OFF_ROAD });
  }
  for (const u of [-150, 150]) addDecor(ctx, 'lamp', ...at(u, -150), rot);
  strew(ctx, ['barrel', 'debris'], 4, x, y, 130, 130);
}

/** An abandoned gun battery: two bunkers behind sandbags, a watchtower, the trucks that were to take the crews away. */
export function battery(ctx, x, y, rot) {
  const rng = ctx.rng, at = frame(x, y, rot);
  pave(ctx, x, y, rot, 230, 130, 0, 'dirt', M.PAVED);
  for (const su of [-1, 1]) {
    place(ctx, 'bunker', { ...xy(at(su * 130, -60)), rot, style: rng.pick(['concrete', 'sandbag']) }, OFF_ROAD);
    lineOf(ctx, 'sandbag', ...at(su * 60, -180), ...at(su * 220, -180), { seg: 60, place: OFF_ROAD });
    place(ctx, 'truck', { ...xy(at(su * 170, 120)), rot: rot + rng.range(-0.5, 0.5), style: 'military' }, OFF_ROAD);
  }
  place(ctx, 'watchtower', { ...xy(at(0, 90)), rot }, OFF_ROAD);
  const group = ctx.groupSeq++;
  for (let k = 0; k < 4; k++) place(ctx, 'crate', { ...xy(at(-40 + (k % 2) * 36, -30 + (k >> 1) * 36)), rot, hw: 17, hh: 17, group }, OFF_ROAD);
  strew(ctx, ['barrel', 'debris', 'skeleton', 'cone'], 9, x, y, 240, 160);
}

/** A freight depot: rows of stacked containers under a crane, a truck still waiting for its load. */
export function depot(ctx, x, y, rot) {
  const rng = ctx.rng, at = frame(x, y, rot), styles = ['blue', 'white', 'rust', 'green'];
  pave(ctx, x, y, rot, 260, 180, 0, 'concrete', M.PAVED);
  place(ctx, 'crane', { ...xy(at(-10, 0)), rot }, OFF_ROAD);
  for (const v of [-130, 130]) {
    const group = ctx.groupSeq++;
    for (let u = -200; u <= 200; u += 100) {
      if (!rng.chance(0.75)) continue;
      place(ctx, 'container', { ...xy(at(u, v)), rot, style: rng.pick(styles), group, height: rng.chance(0.4) ? 100 : undefined }, OFF_ROAD);
    }
  }
  place(ctx, 'truck', { ...xy(at(170, 0)), rot: rot + rng.range(-0.3, 0.3), style: 'cargo' }, OFF_ROAD);
  addCar(ctx, ...at(-190, 10), rot + 0.4, { style: 'pickup', place: OFF_ROAD });
  for (const u of [-240, 240]) addDecor(ctx, 'lamp', ...at(u, 60), rot);
  strew(ctx, ['barrel', 'cone', 'tire', 'debris'], 8, x, y, 240, 100);
}

/** Fruit trees in rows with a store shed at the end. */
export function orchard(ctx, x, y, rot) {
  const rng = ctx.rng, at = frame(x, y, rot), O = LANDMARKS.orchard;
  for (let r = 0; r < O.rows; r++) {
    for (let c = 0; c < O.trees; c++) {
      if (rng.chance(O.missing)) continue;
      place(ctx, 'tree', {
        ...xy(at((c - (O.trees - 1) / 2) * O.step, (r - (O.rows - 1) / 2) * O.step)), r: 11, height: rng.range(...O.height), style: 'broad',
      }, OFF_ROAD);
    }
  }
  const end = (O.trees / 2) * O.step + 70;
  place(ctx, 'barn', { ...xy(at(end, 0)), rot: rot + Math.PI / 2, hw: 72, hh: 46, style: 'red' }, OFF_ROAD);
  strew(ctx, ['haybale', 'log', 'barrel'], 5, ...at(end, 0), 130, 130);
}

/** A row of wind turbines, seen from far away. */
export function turbines(ctx, x, y, rot) {
  const T = LANDMARKS.turbines, at = frame(x, y, rot), n = ctx.rng.int(...T.count);
  for (let k = 0; k < n; k++) {
    const [tx, ty] = at((k - (n - 1) / 2) * T.step, 0);
    if (!place(ctx, 'turbine', { x: tx, y: ty }, OFF_ROAD)) continue;
    pave(ctx, tx, ty, 0, 0, 0, 50, 'gravel');
    addDecor(ctx, 'barrel', tx + 40, ty + 20, 0);
  }
  place(ctx, 'container', { ...xy(at(0, 110)), rot, style: 'white' }, OFF_ROAD);
}

/** A drill rig left at work: a conveyor to an ore tank, spoil boulders, an ore truck. */
export function drill(ctx, x, y, rot) {
  const rng = ctx.rng, at = frame(x, y, rot), group = ctx.groupSeq++;
  pave(ctx, x, y, 0, 0, 0, 210, 'gravel', M.PAVED);
  if (!place(ctx, 'rig', { x, y, rot, hw: 50, hh: 40, group }, OFF_ROAD)) return;
  place(ctx, 'conveyor', { ...xy(at(110, 0)), rot, hw: 62, hh: 13, group }, OFF_ROAD);
  place(ctx, 'silo', { ...xy(at(204, 0)), r: 32, style: 'cement', group }, OFF_ROAD);
  place(ctx, 'truck', { ...xy(at(60, 130)), rot: rot + rng.range(-0.4, 0.4), style: 'cargo' }, OFF_ROAD);
  for (let k = 0; k < 3; k++) place(ctx, 'boulder', { ...xy(at(-140 + rng.range(-20, 20), (k - 1) * 130)), r: rng.range(38, 54) }, OFF_ROAD);
  strew(ctx, ['rubble', 'barrel', 'tire', 'debris'], 9, x, y, 180, 180);
}

/** Where a column was caught in the open: burned-out machines all pointing the same way. */
export function wreckfield(ctx, x, y, rot) {
  const rng = ctx.rng, at = frame(x, y, rot), n = rng.int(...LANDMARKS.wreckfield.count);
  for (let k = 0; k < n; k++) {
    const [wx, wy] = at((Math.floor(k / 2) - (n / 2 - 1) / 2) * 170 + rng.range(-30, 30), (k % 2 ? 1 : -1) * rng.range(60, 110));
    const wreck = { x: wx, y: wy, rot: rot + rng.range(-0.5, 0.5), hw: rng.range(44, 74), hh: rng.range(20, 32), height: rng.range(30, 60) };
    if (!place(ctx, 'wreck', wreck, OFF_ROAD)) continue;
    pave(ctx, wx, wy, 0, 0, 0, rng.range(70, 100), 'ash');
    strew(ctx, ['debris', 'tire', 'rubble', 'skeleton'], 3, wx, wy, 90, 70);
  }
}

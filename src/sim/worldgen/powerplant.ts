import type { Context } from './types.ts';
// The power complex (recipe.special.powerplant, POWERPLANT): cooling towers, turbine halls and stacks around the control building of the night, a switchyard, and lines of
// pylons that carry it all to the city in the south; around it the wall and inside it the works of the night (works.ts).
import { POWERPLANT } from '../../config/missions/outskirts.ts';
import { MASK } from './context.ts';
import { stampShape } from './grid.ts';
import { addDecor, place } from './place.ts';
import { pave } from './surface.ts';
import { lineOf } from './settlements/common.ts';
import { buildWorks } from './works.ts';

const ANY = { forbid: MASK.KEEP, gap: 0 };
const middleOf = (context: Context) => context.anchors.structures!.generator;

/** The level ground it stands on, before the roads are routed. */
export function planPowerplant(context: Context) {
  if (!context.recipe.special?.powerplant) return;
  const [positionX, positionY] = middleOf(context);
  context.pads.push({ x: positionX, y: positionY - 200, r: POWERPLANT.pad, blend: 1 });
}

/** Rows of transformers under their gantries, behind a fence with two gates. */
function switchyard(context: Context, positionX: number, positionY: number) {
  const { hw, hh, rows, each } = POWERPLANT.yard, group = context.groupSeq++, fence = context.groupSeq++;
  pave(context, positionX, positionY, 0, hw, hh, 0, 'gravel', MASK.PAVED);
  for (let row = 0; row < rows; row++) {
    const offsetY = positionY - hh + ((row + 0.5) * 2 * hh) / rows;
    for (let slot = 0; slot < each; slot++) {
      const offsetX = positionX - hw + ((slot + 0.5) * 2 * hw) / each;
      place(context, 'transformer', { x: offsetX, y: offsetY + 40, rot: 0, group }, ANY);
      place(context, 'pylon', { x: offsetX, y: offsetY - 50, rot: 0, r: 14, height: 130, group }, ANY);
    }
  }
  const edges = [[-hw, -hh, hw, -hh], [hw, -hh, hw, hh], [hw, hh, -hw, hh], [-hw, hh, -hw, -hh]];
  edges.forEach(([ax, ay, bx, by], index) => lineOf(
    context, 'fence', positionX + ax, positionY + ay, positionX + bx, positionY + by,
    { style: 'chain', group: fence, gaps: [{ t: 0.5, w: index % 2 ? 170 : 130 }], place: ANY }
  ));
  for (const offsetX of [-hw + 30, hw - 30]) for (const offsetY of [-hh + 30, hh - 30]) addDecor(context, 'lamp', positionX + offsetX, positionY + offsetY, Math.atan2(-offsetY, -offsetX));
}

export function powerplant(context: Context) {
  const [positionX, positionY] = middleOf(context), { towers, halls, stacks, yard, racks, tanks, lines } = POWERPLANT, group = context.groupSeq++;
  pave(context, positionX, positionY - 60, 0, 420, 300, 0, 'concrete', MASK.PAVED);
  for (const [offsetX, offsetY] of towers.at) {
    pave(context, positionX + offsetX, positionY + offsetY, 0, 0, 0, towers.r + 50, 'gravel', MASK.PAVED);
    place(context, 'coolingtower', { x: positionX + offsetX, y: positionY + offsetY, r: towers.r, height: towers.height, group }, ANY);
  }
  for (const [offsetX, offsetY, hw, hh] of halls) {
    pave(context, positionX + offsetX, positionY + offsetY, 0, hw + 70, hh + 70, 0, 'concrete', MASK.PAVED);
    place(context, 'factory', { x: positionX + offsetX, y: positionY + offsetY, rot: 0, hw, hh, height: 170, style: 'turbines', group }, ANY);
  }
  for (const [offsetX, offsetY] of stacks.at) place(context, 'chimney', { x: positionX + offsetX, y: positionY + offsetY, r: stacks.r, height: stacks.height, group }, ANY);
  for (const [offsetX, offsetY, hw] of racks) place(context, 'piperack', { x: positionX + offsetX, y: positionY + offsetY, rot: 0, hw, hh: 13, group }, ANY);
  for (const [offsetX, offsetY] of tanks) place(context, 'tank', { x: positionX + offsetX, y: positionY + offsetY, r: 54, style: 'water', group }, ANY);
  switchyard(context, positionX + yard.at[0], positionY + yard.at[1]);
  for (const [offsetX, offsetY] of lines.from) {
    const line = context.groupSeq++;
    for (let step = 0; positionY + offsetY + step < context.h + lines.past; step += lines.step) place(
      context, 'pylon',
      { x: positionX + offsetX, y: positionY + offsetY + step, rot: 0, r: 17, height: 290, group: line },
      { forbid: MASK.WATER | MASK.ROAD, gap: 0, outside: true }
    );
  }
  stampShape(context.grid, positionX, positionY, 0, 0, 0, POWERPLANT.grounds, 0, (index) => { context.mask[index] |= MASK.PAVED; });
  buildWorks(context, positionX, positionY);
}

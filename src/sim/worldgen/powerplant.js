// The power complex (recipe.special.powerplant, POWERPLANT): cooling towers, turbine halls and stacks around the control building of the night, a switchyard, and lines of
// pylons that carry it all to the city in the south; around it the wall and inside it the works of the night (works.js).
import { POWERPLANT as P } from '../../config/outskirts.js';
import { M } from './context.js';
import { stampShape } from './grid.js';
import { addDecor, place } from './place.js';
import { pave } from './surface.js';
import { lineOf } from './settlements/common.js';
import { buildWorks } from './works.js';

const ANY = { forbid: M.KEEP, gap: 0 };
const middleOf = (ctx) => ctx.anchors.structures.generator;

/** The level ground it stands on, before the roads are routed. */
export function planPowerplant(ctx) {
  if (!ctx.recipe.special?.powerplant) return;
  const [x, y] = middleOf(ctx);
  ctx.pads.push({ x, y: y - 200, r: P.pad, blend: 1 });
}

/** Rows of transformers under their gantries, behind a fence with two gates. */
function switchyard(ctx, x, y) {
  const { hw, hh, rows, each } = P.yard, group = ctx.groupSeq++, fence = ctx.groupSeq++;
  pave(ctx, x, y, 0, hw, hh, 0, 'gravel', M.PAVED);
  for (let r = 0; r < rows; r++) {
    const v = y - hh + ((r + 0.5) * 2 * hh) / rows;
    for (let k = 0; k < each; k++) {
      const u = x - hw + ((k + 0.5) * 2 * hw) / each;
      place(ctx, 'transformer', { x: u, y: v + 40, rot: 0, group }, ANY);
      place(ctx, 'pylon', { x: u, y: v - 50, rot: 0, r: 14, height: 130, group }, ANY);
    }
  }
  const edges = [[-hw, -hh, hw, -hh], [hw, -hh, hw, hh], [hw, hh, -hw, hh], [-hw, hh, -hw, -hh]];
  edges.forEach(([ax, ay, bx, by], k) => lineOf(ctx, 'fence', x + ax, y + ay, x + bx, y + by, { style: 'chain', group: fence, gaps: [{ t: 0.5, w: k % 2 ? 170 : 130 }], place: ANY }));
  for (const u of [-hw + 30, hw - 30]) for (const v of [-hh + 30, hh - 30]) addDecor(ctx, 'lamp', x + u, y + v, Math.atan2(-v, -u));
}

export function powerplant(ctx) {
  const [x, y] = middleOf(ctx), { towers, halls, stacks, yard, racks, tanks, lines } = P, group = ctx.groupSeq++;
  pave(ctx, x, y - 60, 0, 420, 300, 0, 'concrete', M.PAVED);
  for (const [u, v] of towers.at) {
    pave(ctx, x + u, y + v, 0, 0, 0, towers.r + 50, 'gravel', M.PAVED);
    place(ctx, 'coolingtower', { x: x + u, y: y + v, r: towers.r, height: towers.height, group }, ANY);
  }
  for (const [u, v, hw, hh] of halls) {
    pave(ctx, x + u, y + v, 0, hw + 70, hh + 70, 0, 'concrete', M.PAVED);
    place(ctx, 'factory', { x: x + u, y: y + v, rot: 0, hw, hh, height: 170, style: 'turbines', group }, ANY);
  }
  for (const [u, v] of stacks.at) place(ctx, 'chimney', { x: x + u, y: y + v, r: stacks.r, height: stacks.height, group }, ANY);
  for (const [u, v, hw] of racks) place(ctx, 'piperack', { x: x + u, y: y + v, rot: 0, hw, hh: 13, group }, ANY);
  for (const [u, v] of tanks) place(ctx, 'tank', { x: x + u, y: y + v, r: 54, style: 'water', group }, ANY);
  switchyard(ctx, x + yard.at[0], y + yard.at[1]);
  for (const [u, v] of lines.from) {
    const line = ctx.groupSeq++;
    for (let s = 0; y + v + s < ctx.h + lines.past; s += lines.step) place(ctx, 'pylon', { x: x + u, y: y + v + s, rot: 0, r: 17, height: 290, group: line }, { forbid: M.WATER | M.ROAD, gap: 0, outside: true });
  }
  stampShape(ctx.grid, x, y, 0, 0, 0, P.grounds, 0, (i) => { ctx.mask[i] |= M.PAVED; });
  buildWorks(ctx, x, y);
}

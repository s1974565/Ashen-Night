// The wall around the power complex and the building sites behind it (WORKS): what stands at nightfall, and what is still to go up, which waits off the ground (`camp`, raiseCamp) until its turn.
// Leaves map.anchors.works: {ring {x, y, r}, crews [{work, jobs [{kind, x, y, aim, takes, done, camps [ids of what goes up, in order]}]}], exits [[x, y]], core [{kind, x, y, r}], heads, posts [{x, y, aim}]}.
import { SURFACE_ID } from '../../config/catalog.js';
import { STRUCTURES } from '../../config/game.js';
import { WORKS as W, degrees } from '../../config/works.js';
import { TAU } from '../../core/math.js';
import { M, W as WATER } from './context.js';
import { stampShape } from './grid.js';
import { gunStand } from './gunstand.js';
import { addDecor, commitObstacle, makeObstacle } from './place.js';
import { pave } from './surface.js';

const NORTH = -TAU / 4;

export function buildWorks(ctx, x, y) {
  const mx = x + W.ring.at[0], my = y + W.ring.at[1], { ring, wall, bank, pit } = W;
  /** The place at `deg` off the north and r from the middle of the ring, `beside` along it: {x, y, aim (outward)}. */
  const at = (deg, r, beside = 0, back = 0) => {
    const a = NORTH + degrees(deg), c = Math.cos(a), s = Math.sin(a);
    return { x: mx + c * (r - back) - s * beside, y: my + s * (r - back) + c * beside, aim: a };
  };
  const put = (style, { x: u, y: v, aim }, hw, hh, height, group, extra = {}) => {
    const o = makeObstacle(ctx, 'wall', { x: u, y: v, rot: aim + TAU / 4, hw, hh, height, style, shots: false, group });
    Object.assign(o, extra);
    ctx.fixed.add(commitObstacle(ctx, o));
    return o;
  };

  // the outer wall, all the way round; the road from the south runs up to a gate of plate that is welded shut tonight
  const each = 360 / ring.pieces, half = Math.tan(degrees(each / 2)) * (ring.r + ring.hh) + 1, group = ctx.groupSeq++;
  for (let k = 0; k < ring.pieces; k++) put(k * each === 180 ? 'plantgate' : 'plant', at(k * each, ring.r), half, ring.hh, ring.height, group);
  for (const deg of W.crewed) ctx.strongpoint.push(gunStand(ctx, at(deg, ring.r, 0, W.gunBack), W.stand));
  for (let deg = 0; deg < 360; deg += 24) { const p = at(deg + 3, ring.r, 0, 96); addDecor(ctx, 'lamp', p.x, p.y, p.aim + TAU / 2); }
  stampShape(ctx.grid, mx, my, 0, 0, 0, ring.r + ring.open, 0, (i, within) => {
    const d = ring.r + ring.open + within, out = d - ring.r;
    if (out < -430) return;
    ctx.mask[i] |= M.KEEP | M.PAVED;
    if (ctx.wclass[i] >= WATER.SHALLOW || ctx.mask[i] & M.ROAD) return;
    if (Math.abs(out) < 46) pave1(ctx, i, 'gravel');
    else if (out < 0 && ctx.rng.chance(0.75)) pave1(ctx, i, out < -300 ? 'gravel' : 'dirt');
  });

  // the core
  const core = W.core.map(([kind, u, v, r]) => {
    const { radius } = STRUCTURES[kind], c = { kind, x: x + u, y: y + v, r };
    pave(ctx, c.x, c.y, 0, 0, 0, r + 24, 'concrete', M.PAVED);
    const face = Math.atan2(ctx.anchors.player[1] - c.y, ctx.anchors.player[0] - c.x), [hw, hh, height] = W.solid[kind]; // as the model stands (structures.js)
    put('solid', { x: c.x, y: c.y, aim: face - TAU / 4 }, radius * hw, radius * hh, height, ctx.groupSeq++, { vital: true });
    return c;
  });

  // the works
  let camp = 0;
  const jobOf = ([kind, deg, r, takes, done]) => {
    const p = at(deg, r), site = ctx.groupSeq++, job = { kind, x: p.x, y: p.y, aim: p.aim, takes, done, camps: [] };
    pave(ctx, p.x, p.y, p.aim, 90, 120, 0, 'dirt', M.PAVED);
    const parts = kind === 'wall' ? [wall.plates, wall.half, 'inner', wall.hh, wall.height] : kind === 'bank' ? [bank.lumps, bank.half, 'bank', bank.hh, bank.height] : null;
    if (parts) {
      const [n, long, style, hh, height] = parts, hw = long / n;
      for (let k = 0; k < n; k++) {
        const id = `works${camp++}`;
        put(style, at(deg, r, (k - (n - 1) / 2) * 2 * hw), hw + (kind === 'bank' ? 6 : 0.5), hh, height, site, { camp: id });
        job.camps.push(id);
      }
    }
    if (kind === 'pit') put('solid', p, pit.half, pit.half, pit.up, site, { vital: true });
    if (kind === 'pit') put('rigcrane', { ...at(deg, r, pit.crane[0] * (deg > 0 ? -1 : 1), pit.crane[1]), aim: p.aim + (deg > 0 ? -0.36 : 0.36) }, 15, 34, 30, site, { floors: 1 });
    return job;
  };
  const crews = W.crews.map(({ work, jobs }) => ({ work, jobs: jobs.map(jobOf) }));
  for (const [deg, r] of W.floods) { const p = at(deg, r); addDecor(ctx, 'floodmast', p.x, p.y, NORTH + degrees(deg)); }
  for (const [u, v, rot] of W.depot) ctx.fixed.add(commitObstacle(ctx, makeObstacle(ctx, 'truck', { x: x + u, y: y + v, rot, style: 'cargo', group: ctx.groupSeq++ })));
  for (const [u, v] of W.shelters) ctx.fixed.add(commitObstacle(ctx, makeObstacle(ctx, 'bunker', { x: x + u, y: y + v, rot: NORTH, hw: 26, hh: 40, style: 'concrete', group: ctx.groupSeq++ })));
  ctx.anchors.works = {
    ring: { x: mx, y: my, r: ring.r }, crews, core, exits: W.exits.map(([u, v]) => [x + u, y + v]),
    heads: W.heads.at.map((deg) => { const p = at(deg, W.heads.r); return [p.x, p.y]; }), posts: W.posts.at.map((deg) => at(deg, W.posts.r)),
  };
}

function pave1(ctx, i, surface) {
  ctx.surface[i] = SURFACE_ID[surface];
}

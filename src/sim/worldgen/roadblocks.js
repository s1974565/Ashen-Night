// What lies over the convoy's road around every heap on it (map.anchors.road.blocks, ROADBLOCK): cars, buses and lorries that never got through, burnt out long ago (`dry`: nothing in them blows up any more), and what the swarm has
// grown over them since: ribs that meet over the road and a hedge of spires, plates and eggs that runs off to both sides. The heap itself is a machine of the sim's
// (ENEMIES.heap); `block` on an obstacle is the number of the heap it falls with (sim/director/convoy.js), `swept` says that it leaves
// nothing behind then, since the column drives where it stood.
import { CONVOY, ROADBLOCK } from '../../config/convoy.js';
import { lerp } from '../../core/math.js';
import { M, keepClear } from './context.js';
import { place } from './place.js';

const R = ROADBLOCK, DRY = { forbid: M.WATER, gap: 0 };

/** The k-th heap's: u is how far to the side of the road, v how far along it. */
function cover(ctx, { x, y, dx, dy, block }, k) {
  const { rng } = ctx, group = ctx.groupSeq++, { arch, hedge, plates, askew } = R, look = R.looks[CONVOY.blocks[block].look];
  const put = (kind, u, v, spec) => {
    const o = place(ctx, kind, { x: x - dy * u + dx * v, y: y + dx * u + dy * v, group, ...spec }, DRY);
    if (o) Object.assign(o, { block: k, ...(Math.abs(u) < R.swept && { swept: true }) });
    return o;
  };
  const along = Math.atan2(dy, dx), across = Math.atan2(dx, -dy); // the direction of +v and of +u
  const flip = k % 2 ? -1 : 1, room = ctx.anchors.road.blocks[k - 1]?.block === block ? R.between : Infinity; // no further back than the heap before it
  for (const [kind, u, v, turn, spec] of look.wrecks) {
    if (-v > room) continue;
    const o = put(kind, u * flip, v, { fuel: 'dry', rot: along + turn * flip + rng.range(-askew, askew), ...spec });
    if (o && kind === 'bus') o.damage = 1;
  }
  for (const side of [-1, 1]) {
    const inward = across + (side > 0 ? Math.PI : 0), at = (range, t) => rng.range(lerp(range[0][0], range[1][0], t), lerp(range[0][1], range[1][1], t));
    for (const v of arch.along.slice(0, look.arch)) put('rib', side * arch.off, v, { rot: inward, r: arch.r, height: arch.height });
    for (let u = hedge.from; u <= hedge.reach; u += hedge.step) {
      const t = (u - hedge.from) / (hedge.reach - hedge.from), v = rng.range(-hedge.wander, hedge.wander);
      if (!rng.chance(look.hedge)) continue;
      put('spire', side * u, v, { r: at(hedge.spire, t), height: at(hedge.height, t) });
      if (rng.chance(hedge.eggs)) put('eggs', side * (u + hedge.step / 2), v - hedge.step, { r: rng.range(16, 24) });
    }
    if (look.hedge > 0.5) for (const u of plates.at) put('scutes', side * u, -plates.along, { rot: across + rng.range(-0.2, 0.2) });
  }
}

export function roadblocks(ctx) {
  ctx.anchors.road.blocks.forEach((at, k) => {
    cover(ctx, at, k);
    keepClear(ctx, at.x, at.y, R.clear, at.x + at.dy * R.hedge.reach, at.y - at.dx * R.hedge.reach);
    keepClear(ctx, at.x, at.y, R.clear, at.x - at.dy * R.hedge.reach, at.y + at.dx * R.hedge.reach);
  });
}

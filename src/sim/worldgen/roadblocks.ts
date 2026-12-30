import type { Anchors } from '../terrain.ts';
import type { Context, ObjectSpec } from './types.ts';
// What lies over the convoy's road around every heap on it (map.anchors.road.blocks, ROADBLOCK): cars, buses and lorries that never got through, burnt out long ago (`dry`: nothing in them blows up any more), and what the swarm has
// grown over them since: ribs that meet over the road and a hedge of spires, plates and eggs that runs off to both sides. The heap itself is a machine of the sim's
// (ENEMIES.heap); `block` on an obstacle is the number of the heap it falls with (sim/director/convoy.ts), `swept` says that it leaves
// nothing behind then, since the column drives where it stood.
import { CONVOY, ROADBLOCK } from '../../config/missions/convoy.ts';
import { lerp } from '../../core/math.ts';
import { MASK, keepClear } from './context.ts';
import { place } from './place.ts';

const DRY = { forbid: MASK.WATER, gap: 0 };

/** The k-th heap's: u is how far to the side of the road, v how far along it. */
function cover(context: Context, { x: positionX, y: positionY, dx, dy, block }: NonNullable<Anchors['road']>['blocks'][number], slot: number) {
  const { rng } = context, group = context.groupSeq++, { arch, hedge, plates, askew } = ROADBLOCK, look = ROADBLOCK.looks[CONVOY.blocks[block].look as keyof typeof ROADBLOCK.looks];
  const put = (kind: string, offsetX: number, offsetY: number, spec: Partial<ObjectSpec>) => {
    const scenery = place(context, kind, { x: positionX - dy * offsetX + dx * offsetY, y: positionY + dx * offsetX + dy * offsetY, group, ...spec }, DRY);
    if (scenery) Object.assign(scenery, { block: slot, ...(Math.abs(offsetX) < ROADBLOCK.swept && { swept: true }) });
    return scenery;
  };
  const along = Math.atan2(dy, dx), across = Math.atan2(dx, -dy); // the direction of +v and of +u
  const flip = slot % 2 ? -1 : 1, room = context.anchors.road!.blocks[slot - 1]?.block === block ? ROADBLOCK.between : Infinity; // no further back than the heap before it
  for (const [kind, offsetX, offsetY, turn, spec] of look.wrecks) {
    if (-offsetY > room) continue;
    const scenery = put(kind, offsetX * flip, offsetY, { fuel: 'dry', rot: along + turn * flip + rng.range(-askew, askew), ...spec });
    if (scenery && kind === 'bus') scenery.damage = 1;
  }
  for (const side of [-1, 1]) {
    const inward = across + (side > 0 ? Math.PI : 0), at = (range: number[][], progress: number) => rng.range(lerp(range[0][0], range[1][0], progress), lerp(range[0][1], range[1][1], progress));
    for (const offsetY of arch.along.slice(0, look.arch)) put('rib', side * arch.off, offsetY, { rot: inward, r: arch.r, height: arch.height });
    for (let offsetX = hedge.from; offsetX <= hedge.reach; offsetX += hedge.step) {
      const progress = (offsetX - hedge.from) / (hedge.reach - hedge.from), offsetY = rng.range(-hedge.wander, hedge.wander);
      if (!rng.chance(look.hedge)) continue;
      put('spire', side * offsetX, offsetY, { r: at(hedge.spire, progress), height: at(hedge.height, progress) });
      if (rng.chance(hedge.eggs)) put('eggs', side * (offsetX + hedge.step / 2), offsetY - hedge.step, { r: rng.range(16, 24) });
    }
    if (look.hedge > 0.5) for (const offsetX of plates.at) put('scutes', side * offsetX, -plates.along, { rot: across + rng.range(-0.2, 0.2) });
  }
}

export function roadblocks(context: Context) {
  context.anchors.road!.blocks.forEach((at, index) => {
    cover(context, at, index);
    keepClear(context, at.x, at.y, ROADBLOCK.clear, at.x + at.dy * ROADBLOCK.hedge.reach, at.y - at.dx * ROADBLOCK.hedge.reach);
    keepClear(context, at.x, at.y, ROADBLOCK.clear, at.x - at.dy * ROADBLOCK.hedge.reach, at.y + at.dx * ROADBLOCK.hedge.reach);
  });
}

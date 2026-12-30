// A valley whose people were driven out years ago (recipe.special.overrun): nobody lights a lamp any more, gardens are gone, houses are battered or have
// fallen in, the worse the nearer the swarm is, and what it grows creeps over what is left (growth.js says how much there is where).
import { OVERRUN } from '../../config/worldgen.js';
import { usualStyles } from '../../config/catalog.js';
import { clamp, lerp } from '../../core/math.js';
import { growthAt } from './growth.js';
import { growSome } from './hive.js';
import { addDecor } from './place.js';

const LIVED_IN = new Set(['house', 'barn', 'church', 'shop', 'apartment', 'building', 'greenhouse', 'warehouse', 'bunker', 'kiosk', 'gasstation']);
const LEFT = new Set(['car', 'bus', 'truck', 'container', 'silo', 'watertower', 'tank', 'rig', 'conveyor', 'wagon', 'watchtower', 'tower', 'crane']);
const GONE = new Set(['lamp', 'neon', 'trafficlight', 'flowers', 'crop', 'laundry', 'haybale']);

/** After everything else stands: the years since. */
export function abandon(ctx) {
  if (!ctx.recipe.special?.overrun) return;
  const { rng } = ctx, D = OVERRUN;
  ctx.decor = ctx.decor.filter((d) => !GONE.has(d.kind));
  for (const o of ctx.obstacles) {
    const lived = LIVED_IN.has(o.kind);
    if ((!lived && !LEFT.has(o.kind)) || o.vital) continue;
    const g = growthAt(ctx, o.x, o.y);
    if (lived && D.falls.includes(o.kind) && rng.chance(lerp(...D.fallen, g))) { // roof and floors are down, some walls stand
      Object.assign(o, { kind: 'ruin', style: rng.pick(usualStyles('ruin')), height: o.height * rng.range(...D.stump), floors: undefined });
      addDecor(ctx, 'rubble', o.x + rng.range(-1, 1) * (o.hw + 20), o.y + rng.range(-1, 1) * (o.hh + 20), rng.next() * 6);
    }
    o.damage = clamp(lerp(...D.worn, g) + rng.range(-0.12, 0.12), 0.05, D.most);
  }
  growSome(ctx, D);
}

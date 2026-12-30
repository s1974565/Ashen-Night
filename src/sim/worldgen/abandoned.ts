import type { Context } from './types.ts';
// A valley whose people were driven out years ago (recipe.special.overrun): nobody lights a lamp any more, gardens are gone, houses are battered or have
// fallen in, the worse the nearer the swarm is, and what it grows creeps over what is left (growth.ts says how much there is where).
import { OVERRUN } from '../../config/world/worldgen.ts';
import { usualStyles } from '../../config/world/catalog.ts';
import { clamp, lerp } from '../../core/math.ts';
import { growthAt } from './growth.ts';
import { growSome } from './hive.ts';
import { addDecor } from './place.ts';

const LIVED_IN = new Set(['house', 'barn', 'church', 'shop', 'apartment', 'building', 'greenhouse', 'warehouse', 'bunker', 'kiosk', 'gasstation']);
const LEFT = new Set(['car', 'bus', 'truck', 'container', 'silo', 'watertower', 'tank', 'rig', 'conveyor', 'wagon', 'watchtower', 'tower', 'crane']);
const GONE = new Set(['lamp', 'neon', 'trafficlight', 'flowers', 'crop', 'laundry', 'haybale']);

/** After everything else stands: the years since. */
export function abandon(context: Context) {
  if (!context.recipe.special?.overrun) return;
  const { rng } = context;
  context.decor = context.decor.filter((decor) => !GONE.has(decor.kind));
  for (const scenery of context.obstacles) {
    const lived = LIVED_IN.has(scenery.kind);
    if ((!lived && !LEFT.has(scenery.kind)) || scenery.vital) continue;
    const grid = growthAt(context, scenery.x, scenery.y);
    if (lived && OVERRUN.falls.includes(scenery.kind) && rng.chance(lerp(...OVERRUN.fallen, grid))) { // roof and floors are down, some walls stand
      Object.assign(scenery, { kind: 'ruin', style: rng.pick(usualStyles('ruin')), height: scenery.height * rng.range(...OVERRUN.stump), floors: undefined });
      addDecor(context, 'rubble', scenery.x + rng.range(-1, 1) * (scenery.hw! + 20), scenery.y + rng.range(-1, 1) * (scenery.hh! + 20), rng.next() * 6);
    }
    scenery.damage = clamp(lerp(...OVERRUN.worn, grid) + rng.range(-0.12, 0.12), 0.05, OVERRUN.most);
  }
  growSome(context, OVERRUN);
}

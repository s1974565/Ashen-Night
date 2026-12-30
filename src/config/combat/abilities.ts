import type { Catalog } from '../records.ts';
// What the mech learns to do over the campaign, bought with parts (`cost`). A pilot on foot can always dodge and jump.
import { T, worded } from '../../text/index.ts';

const abilitiesData = worded({
  dash: { cost: 35 },
  airJump: { cost: 40, rise: 2.1 }, // rise: × the speed of a jump: 188 up, so that from the foot of a flood door (DEFENCE.barrage) one gets back over the rail of its bridge, 191 up, even if the key is pressed twice in quick succession
  slam: {
    cost: 45, radius: 150, damage: 16, ap: 4, knock: 460, cooldown: 2.5, from: 0.75, // from: the least impact of a landing (1: a full jump) that sets it off
  },
  seeker: {
    cost: 50,
    reach: 260, // how far around the aimed spot a rocket finds its own target
    least: 3, // armour of a machine worth a rocket of its own
    each: 2, // rockets sent at one machine
    armor: 90, // each level of a machine's armour is worth being this much nearer
  },
}, () => T.abilities);
export const ABILITIES = abilitiesData as Catalog<typeof abilitiesData>;

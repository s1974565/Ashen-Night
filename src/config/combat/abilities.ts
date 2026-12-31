import type { Catalog } from '../records.ts';
// Mech abilities cost parts. A pilot on foot can always dodge and jump.
import { T, worded } from '../../text/index.ts';

const abilitiesData = worded({
  airJump: { cost: 50, speed: 336 }, // Clears the dam bridge rail even on an immediate second jump.
  dash: { cost: 35 },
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

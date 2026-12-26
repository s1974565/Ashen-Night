// What the mech learns to do over the campaign. `night`: comes by itself from that night on; `cost`: bought with parts; `needs`: of no use without that one.
// Free play, the three-line defence and the breakthrough have them all. A pilot on foot can always dodge and jump.
import { T, worded } from '../text/index.js';

export const ABILITIES = worded({
  rockets: { night: 2 },
  dash: { cost: 35 },
  airJump: { cost: 40, rise: 1.15 }, // rise: × the speed of a jump
  slam: {
    cost: 45, radius: 150, damage: 16, ap: 4, knock: 460, cooldown: 2.5, from: 0.75, // from: the least impact of a landing (1: a full jump) that sets it off
  },
  seeker: {
    needs: 'rockets', cost: 50,
    reach: 260, // how far around the aimed spot a rocket finds its own target
    least: 3, // armour of a machine worth a rocket of its own
    each: 2, // rockets sent at one machine
    armor: 90, // each level of a machine's armour is worth being this much nearer
  },
}, () => T.abilities);

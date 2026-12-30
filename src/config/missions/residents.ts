import type { Tuning } from '../records.ts';
// People who are nobody's soldiers (sim/residents.ts, render/props/people.ts): those who wait for the trains at Newfield, and whoever else a night puts there. They walk, wait, run from what
// comes, and one hit from anything kills them. Units, u/s and s.
export const RESIDENTS = {
  radius: 5,
  walk: [17, 25], hurry: 34, run: 46, rush: [36, 46], // u/s: 4.6 m/s is as fast as somebody runs who never trained for it
  tall: [0.94, 1.1], child: { tall: 0.62, baby: 0.4 }, bag: 0.45, // child: always with a grown-up; baby: out of a pram
  kin: {
    hand: [-1, 7.5, 0], arms: [3.6, 0.6, 8.4], up: [-0.4, 0, 13.4], small: 0.6, pram: 15, reach: 260
  }, // a child with its grown-up: [before, beside, above] them; up to `small` it is taken up when they run; pram: how far before them
  look: 0.45, // s between two looks around, each of them at its own moment
  fear: { enemy: 460, beyond: 230, strike: 70, calm: 2.5 }, // so near a machine of the swarm (`beyond`: one still outside the line), or so far inside the edge of a strike, one runs; for so long after the last look that showed something
  lie: 1, // s in which one falls
  shy: 14, bags: 240, // so far they keep from the player's machine; of what they drop as they run, so much stays on the ground
  most: 1500, // of them on the field at once: what the mesh holds
} satisfies Tuning;

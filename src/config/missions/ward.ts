// The places no strike may fall on while people are at work or on their way there (sim/ward.ts): the power complex, the station and the carriers of the convoy; and the crews of the power complex (sim/people.ts). Who waits at the station: residents.ts.

export const WARD = {
  share: 0.1, // a strike that lies on the cores with more than this share of its ground is not flown
  cover: 0.5, // nor one, however wide, that lies on more than this share of any one core
  samples: 240, // places of its ground that are looked at
  edge: 40, // a round that would land in a core all the same comes down this far outside it
  // When the outer line counts as broken: so many of the swarm's machines on the ground behind it, for so many s; a large one counts for more
  broken: { count: 22, time: 1.2, large: 8, every: 0.2 },
  // The question back before a strike over people: how long it stands, and the least time before the second click counts (one click is not two)
  ask: {
    time: 5, least: 0.25, clear: 50, run: 9, heard: { lane: 120, spot: 260 }
  }, // clear: people this near its ground count too; run: s for which they keep out of there; heard: so far beyond the end of its lane, or the edge of its circle, the sirens send them running
  roof: { refuse: 0.6, hint: 0.2 }, // a strike of which this share would be stopped by the swarm's roof (sim/places.ts) is not called; from `hint` on the aim says that a part will be
  report: 1.5, // s after its last round until the radio says whether anybody was hit
};

/** Those who work there and can be lost. Units/s: a person of 18 units runs 4 to 5.5 m/s, a mite 15. */
export const PEOPLE = {
  most: 900, // how many a night can show
  radius: 5, walk: [15, 21], run: [36, 46], startle: [0.1, 0.6], // startle: s until each of them has understood and runs
  freeze: { share: 0.18, for: [0.8, 2] }, // so many of them stand there for a moment longer, hands to their heads
  alarm: { sight: 460, outside: 230, hole: 800, near: 150 }, // they run already when a machine is behind the line within `sight` or beyond it within `outside`, or a hole opens within `hole`; in a panic whoever runs sets off those this `near`
  trip: { rate: 0.05, chased: 0.13, for: [0.8, 1.4] }, // chance a second that one falls over its own feet, with machines near it; s until it runs on
  hide: { share: 0.22, reach: 190, for: [1.5, 4], till: 170 }, // so many crouch behind something first, until they have been there so long or a machine is as near as `till`
  climb: 24, // units a second down a ladder
  weave: 0.3, // rad they swerve while they run
  tire: { after: 12, to: 0.8 }, // whoever has run so long goes on at this share
  touch: 7, // a machine this near to one has it; one blow is enough
  hunt: { reach: 260, each: 2, every: 0.35, chance: 0.5 }, // machines this near turn on one, so many on each
  blast: 0.8, // share of a blast's radius within which it kills
  away: { reach: 320, weight: 1.6 }, // they run round machines and out of strikes nearer than this
  arrive: 34, slices: 4, // slices: steps over which everybody is looked at once
};
